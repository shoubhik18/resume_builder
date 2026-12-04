import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * The student's camera, microphone and the shared AudioContext for one interview (JOIN-1 to JOIN-5,
 * ROOM-3, ROOM-5).
 *
 * One provider wraps the pre-join page and the room, so the camera is asked for once and never
 * restarts when the screen changes. Nothing here records or stores media: the stream only feeds the
 * preview, the level meter and the answer recorder.
 *
 * - `request` asks the browser for the devices. The newest request wins; a stream that arrives for an
 *   older request, or after `release` or unmount, is stopped at once.
 * - The AudioContext is created for every round, including the camera-only coding round, because the
 *   interviewer's voice plays through it. It starts suspended until `unlockAudio` runs inside a click.
 * - `cameraLive` is false when the camera track ends or is muted, and true again when it unmutes.
 * - `release` stops every track, closes the context and goes back to idle.
 */

export type MediaStatus =
  | "idle"
  | "requesting"
  | "ready"
  | "denied"
  | "missing"
  | "busy"
  | "insecure"
  | "error";

export interface MediaSessionValue {
  status: MediaStatus;
  stream: MediaStream | null;
  audioContext: AudioContext | null;
  cameraLive: boolean;
  request(options: { audio: boolean }): Promise<void>;
  unlockAudio(): Promise<void>;
  release(): void;
}

const MediaSessionContext = createContext<MediaSessionValue | null>(null);

interface LiveSession {
  stream: MediaStream;
  ctx: AudioContext;
  removeListeners(): void;
}

function statusForError(error: unknown): MediaStatus {
  switch ((error as { name?: string } | null)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
    case "DevicesNotFoundError":
      return "missing";
    case "NotReadableError":
    case "TrackStartError":
      return "busy";
    default:
      return "error";
  }
}

function stopTracks(stream: MediaStream): void {
  stream.getTracks().forEach((track) => track.stop());
}

function createAudioContext(): AudioContext {
  const scope = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Constructor = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Constructor) throw new Error("This browser has no Web Audio.");
  return new Constructor();
}

export function MediaSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<MediaStatus>("idle");
  const [devices, setDevices] = useState<{ stream: MediaStream; audioContext: AudioContext } | null>(
    null,
  );
  const [cameraLive, setCameraLive] = useState(false);
  const live = useRef<LiveSession | null>(null);
  const requestId = useRef(0);
  const mounted = useRef(true);

  const teardown = useCallback(() => {
    const session = live.current;
    live.current = null;
    if (!session) return;
    session.removeListeners();
    stopTracks(session.stream);
    try {
      void Promise.resolve(session.ctx.close()).catch(() => {});
    } catch {
      // Already closed.
    }
  }, []);

  const release = useCallback(() => {
    requestId.current += 1;
    teardown();
    setDevices(null);
    setCameraLive(false);
    setStatus("idle");
  }, [teardown]);

  const request = useCallback(
    async ({ audio }: { audio: boolean }) => {
      const id = (requestId.current += 1);
      teardown();
      setDevices(null);
      setCameraLive(false);

      const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
      const secure = (globalThis as { isSecureContext?: boolean }).isSecureContext !== false;
      if (!secure || !mediaDevices?.getUserMedia) {
        setStatus("insecure");
        return;
      }
      setStatus("requesting");

      let stream: MediaStream;
      try {
        stream = await mediaDevices.getUserMedia({
          video: true,
          audio: audio
            ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            : false,
        });
      } catch (error) {
        if (id === requestId.current) setStatus(statusForError(error));
        return;
      }
      if (id !== requestId.current || !mounted.current) {
        stopTracks(stream);
        return;
      }

      let ctx: AudioContext;
      try {
        ctx = createAudioContext();
      } catch {
        stopTracks(stream);
        setStatus("error");
        return;
      }

      const video = stream.getVideoTracks()[0];
      const listeners: Array<[string, () => void]> = [
        ["ended", () => setCameraLive(false)],
        ["mute", () => setCameraLive(false)],
        ["unmute", () => setCameraLive(true)],
      ];
      listeners.forEach(([type, handler]) => video?.addEventListener(type, handler));
      live.current = {
        stream,
        ctx,
        removeListeners: () =>
          listeners.forEach(([type, handler]) => video?.removeEventListener(type, handler)),
      };
      setDevices({ stream, audioContext: ctx });
      setCameraLive(Boolean(video) && video!.readyState === "live" && !video!.muted);
      setStatus("ready");
    },
    [teardown],
  );

  const unlockAudio = useCallback(async () => {
    const ctx = live.current?.ctx;
    if (!ctx || ctx.state === "running") return;
    try {
      await ctx.resume();
    } catch {
      // The browser refused. The speaker reports the failed voice and the room says so.
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestId.current += 1;
      teardown();
    };
  }, [teardown]);

  const value = useMemo<MediaSessionValue>(
    () => ({
      status,
      stream: devices?.stream ?? null,
      audioContext: devices?.audioContext ?? null,
      cameraLive,
      request,
      unlockAudio,
      release,
    }),
    [status, devices, cameraLive, request, unlockAudio, release],
  );

  return <MediaSessionContext.Provider value={value}>{children}</MediaSessionContext.Provider>;
}

export function useMediaSession(): MediaSessionValue {
  const value = useContext(MediaSessionContext);
  if (!value) throw new Error("useMediaSession must be used inside a MediaSessionProvider.");
  return value;
}
