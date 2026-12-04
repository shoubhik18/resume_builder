import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

interface State<T> {
  path: string | null;
  data: T | null;
  error: string | null;
}

export interface Resource<T> {
  data: T | null;
  error: string | null;
  reload(): Promise<void>;
}

/**
 * GETs `path` and keeps the result. A null path means do not fetch.
 * A response that arrives after the path changed, a newer load started, or the
 * component unmounted is dropped, and `reload()` after unmount does nothing. A failed request sets `error` and keeps `data`.
 */
export function useResource<T>(path: string | null): Resource<T> {
  const [state, setState] = useState<State<T>>({ path: null, data: null, error: null });
  const pathRef = useRef(path);
  const latest = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  // Declared before the load effect so it is true when the first load runs.
  // Set on every mount so StrictMode's mount, unmount, mount ends mounted.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (target: string | null) => {
    if (!mounted.current) return;
    inFlight.current?.abort();
    const id = ++latest.current;
    if (target === null) return;
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    try {
      const data = await api<T>(target, { signal: ctrl.signal });
      if (id === latest.current) setState({ path: target, data, error: null });
    } catch (e) {
      if (id !== latest.current) return;
      const error = e instanceof Error ? e.message : String(e);
      setState((prev) => ({ path: target, data: prev.path === target ? prev.data : null, error }));
    }
  }, []);

  useEffect(() => {
    pathRef.current = path;
    void load(path);
    return () => {
      latest.current++;
      inFlight.current?.abort();
    };
  }, [path, load]);

  const reload = useCallback(() => load(pathRef.current), [load]);

  // Data held for another path is not this path's data.
  const current = state.path === path;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    reload,
  };
}
