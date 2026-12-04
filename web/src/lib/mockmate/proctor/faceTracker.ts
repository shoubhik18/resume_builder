import { gazeFromBlendshapes, headPoseFromMatrix, type Gaze, type HeadPose } from "./headPose";
import { FACE_MODEL_PATH, WASM_BASE_PATH } from "./mediapipeAssets";
import type { FaceCheckFailure } from "./types";

/**
 * Counts the faces in the camera stream with MediaPipe Face Landmarker, on this device.
 *
 * - The library (and its ~15 MB engine) is only downloaded when a tracker first starts: the pre-join
 *   page starts one, so it is ready before the room opens. One landmarker is shared by every tracker.
 * - The GPU delegate is tried first, then the CPU. If neither loads, `onUnavailable` is called and
 *   the round goes on with the browser checks only.
 * - Frames come from a muted, hidden <video> playing the same stream, about 8 times a second: enough
 *   for 2 s windows, and light next to the audio work on the main thread.
 * - Nothing leaves the device: only the count of faces, the head angles and the eye direction are
 *   reported (no image, no landmarks).
 */

export interface FaceReading {
  faces: number;
  /** Epoch ms, on the same clock as the proctor session. */
  at: number;
  /** Head angles and eye direction, when exactly one face is in view. */
  pose: HeadPose | null;
  gaze: Gaze | null;
}

interface Landmarker {
  detectForVideo(
    video: HTMLVideoElement,
    timestamp: number,
  ): {
    faceLandmarks: unknown[];
    facialTransformationMatrixes?: Array<{ data: ArrayLike<number> }>;
    faceBlendshapes?: Array<{ categories: Array<{ categoryName: string; score: number }> }>;
  };
}

let loading: Promise<Landmarker> | null = null;
let lastTimestamp = 0;

/** MediaPipe's routine notes: TFLite "INFO:" lines and glog info/warning lines ("I0000 …", "W0000 …"). */
export function isEngineNote(args: unknown[]): boolean {
  const first = args[0];
  return typeof first === "string" && /^(INFO:|[IW]\d{4} )/.test(first);
}

/**
 * Runs `start` with MediaPipe's notes kept out of console.error.
 *
 * The engine logs everything, notes included, through console.error, and the Next.js dev overlay
 * shows each one as an error. The engine binds console.error once, while a task is being created,
 * so a filter installed for that moment stays with the engine; console.error itself is restored
 * straight after. Real engine errors ("E…", "F…") and every other caller still get through.
 */
async function withEngineNotesHidden<T>(start: () => Promise<T>): Promise<T> {
  const original = console.error;
  const filtered = (...args: unknown[]) => {
    if (!isEngineNote(args)) original.apply(console, args);
  };
  console.error = filtered;
  try {
    return await start();
  } finally {
    // Leave it alone if something else replaced it in the meantime.
    if (console.error === filtered) console.error = original;
  }
}

/** Where MediaPipe sends its usage logs. */
const ENGINE_TELEMETRY = "https://odml.pa.googleapis.com/";
let telemetryBlocked = false;

/**
 * Keeps MediaPipe's usage logging on the device.
 *
 * MediaPipe 1.2.3 posts a small usage log (library version and counters, no images) to Google every
 * minute, with our site as the origin, and has no option to turn it off. We serve the engine and
 * model ourselves so the page talks to no third party; this keeps that true. Requests to that one
 * address get a local 403 instead of leaving the browser, which MediaPipe treats as a failed send:
 * it stops its upload timer. Every other fetch goes through untouched.
 */
function blockEngineTelemetry(): void {
  if (telemetryBlocked || typeof window === "undefined" || typeof window.fetch !== "function") return;
  telemetryBlocked = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(ENGINE_TELEMETRY)) {
      return Promise.resolve(new Response(null, { status: 403, statusText: "Blocked by MockMate" }));
    }
    return original(input, init);
  };
}

/** Loads the shared landmarker once. A failed load is forgotten, so a later tracker can try again. */
export function loadFaceLandmarker(): Promise<Landmarker> {
  blockEngineTelemetry();
  if (!loading) {
    loading = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);
      const create = (delegate: "GPU" | "CPU") =>
        withEngineNotesHidden(() =>
          FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_MODEL_PATH, delegate },
            runningMode: "VIDEO",
            // Two, so a second person can be noticed.
            numFaces: 2,
            // Head angles and eye direction, for the attention check.
            outputFacialTransformationMatrixes: true,
            outputFaceBlendshapes: true,
          }),
        );
      try {
        return await create("GPU");
      } catch {
        return await create("CPU");
      }
    })();
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** VIDEO mode needs strictly increasing timestamps, also across trackers sharing the landmarker. */
function nextTimestamp(): number {
  lastTimestamp = Math.max(performance.now(), lastTimestamp + 1);
  return lastTimestamp;
}

export interface FaceTrackerHandlers {
  onReading(reading: FaceReading): void;
  onUnavailable(reason: FaceCheckFailure): void;
}

/** Starts counting faces in `stream`. Returns a function that stops it. */
export function startFaceTracker(
  stream: MediaStream,
  handlers: FaceTrackerHandlers,
  options: { intervalMs?: number } = {},
): () => void {
  const intervalMs = options.intervalMs ?? 125;
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  void video.play()?.catch?.(() => {});

  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    stopped = true;
    if (timer !== null) clearInterval(timer);
    timer = null;
    video.pause();
    video.srcObject = null;
  };

  loadFaceLandmarker().then(
    landmarker => {
      if (stopped) return;
      let lastFrameTime = -1;
      timer = setInterval(() => {
        // Wait for a decoded frame, and skip a frame that was already read.
        if (video.readyState < 2 || video.currentTime === lastFrameTime) return;
        lastFrameTime = video.currentTime;
        let result: ReturnType<Landmarker["detectForVideo"]>;
        try {
          result = landmarker.detectForVideo(video, nextTimestamp());
        } catch {
          stop();
          handlers.onUnavailable("detect_failed");
          return;
        }
        const faces = result.faceLandmarks.length;
        const one = faces === 1;
        handlers.onReading({
          faces,
          at: Date.now(),
          pose: one ? headPoseFromMatrix(result.facialTransformationMatrixes?.[0]?.data) : null,
          gaze: one ? gazeFromBlendshapes(result.faceBlendshapes?.[0]?.categories) : null,
        });
      }, intervalMs);
    },
    () => {
      if (!stopped) handlers.onUnavailable("model_load_failed");
    },
  );

  return stop;
}
