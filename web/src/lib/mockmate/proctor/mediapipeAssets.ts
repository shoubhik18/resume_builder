/**
 * Where the app serves the face check's files from (never a CDN).
 *
 * - The engine is copied out of node_modules by scripts/copy-mediapipe.mjs into a folder named after
 *   the installed version. TASKS_VISION_VERSION must equal the exact version of
 *   @mediapipe/tasks-vision in package.json: change both together, or the engine is not found.
 * - The model is committed under public/mediapipe; its name carries Google's model version.
 * - Both paths are cached for a year (next.config.mjs), which is safe because a new version is a new URL.
 */
export const TASKS_VISION_VERSION = "1.2.3";

export const WASM_BASE_PATH = `/mediapipe/tasks-vision-${TASKS_VISION_VERSION}`;

/** float16 Face Landmarker, model version 1, from storage.googleapis.com/mediapipe-models. */
export const FACE_MODEL_PATH = "/mediapipe/face_landmarker-float16-v1.task";
