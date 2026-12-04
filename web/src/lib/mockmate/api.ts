import { refreshAccessToken } from '@/lib/api/api.service';
import { getAccessToken } from '@/lib/auth/token-storage';

const TIMEOUT_MESSAGE = 'Request timed out. Try again.';

/** The MockMate service answers under /api/v1; the app reaches it through this prefix (see next.config.mjs). */
const SERVICE_PREFIX = '/api/v1/';
const PROXY_PREFIX = '/api/mockmate/';

export interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  blob?: boolean;
  signal?: AbortSignal;
  /** Lets the request finish after the page closes (fetch keepalive; the body must stay under 64 KB). */
  keepalive?: boolean;
}

export class ApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let unauthorizedHandler: () => void = () => {};

/** Called when a request is still unauthorized after the session was refreshed. */
export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

interface ErrorBody {
  error?: unknown;
  detail?: unknown;
}

function errText(data: ErrorBody | null, fallback: string): string {
  if (!data) return fallback;
  if (typeof data.error === 'string') return data.error;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join(' ');
  }
  if (data.detail) return JSON.stringify(data.detail);
  return fallback;
}

/** Service paths are written as /api/v1/...; the browser sends them to /api/mockmate/.... */
function toProxyPath(path: string): string {
  return path.startsWith(SERVICE_PREFIX) ? PROXY_PREFIX + path.slice(SERVICE_PREFIX.length) : path;
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  const access = getAccessToken();
  if (access && !headers.Authorization) headers.Authorization = `Bearer ${access}`;

  let body = opts.body as BodyInit | null | undefined;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  // One controller feeds fetch: the timeout and the caller's signal both abort it.
  const ctrl = new AbortController();
  let timedOut = false;
  const timeoutMs = opts.timeoutMs ?? (opts.blob ? 60000 : 45000);
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const callerSignal = opts.signal;
  const onCallerAbort = () => ctrl.abort(callerSignal?.reason);
  if (callerSignal) {
    if (callerSignal.aborted) onCallerAbort();
    else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  let res: Response;
  try {
    res = await fetch(toProxyPath(path), {
      method: opts.method || 'GET',
      headers,
      body,
      credentials: 'same-origin',
      signal: ctrl.signal,
      ...(opts.keepalive ? { keepalive: true } : {}),
    });
  } catch (e) {
    // DOMException may come from another realm, so match on name, not instanceof.
    if (timedOut && (e as { name?: string } | null)?.name === 'AbortError') {
      throw new ApiError(TIMEOUT_MESSAGE);
    }
    throw e;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  // The access token lasts minutes. On 401 take a new one once (shared with the rest of the app) and retry.
  if (res.status === 401 && !retried) {
    if (await refreshAccessToken()) return api<T>(path, opts, true);
  }

  if (opts.blob) {
    if (!res.ok) {
      let data: ErrorBody | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.status === 401) unauthorizedHandler();
      throw new ApiError(errText(data, `Request failed (${res.status})`), res.status);
    }
    return (await res.blob()) as T;
  }

  const ctype = res.headers.get('content-type') || '';
  let data: ErrorBody | null;
  if (ctype.includes('application/json')) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = text ? { error: text } : {};
  }

  if (!res.ok) {
    if (res.status === 401) unauthorizedHandler();
    throw new ApiError(errText(data, `Request failed (${res.status})`), res.status);
  }
  return data as T;
}
