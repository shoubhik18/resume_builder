/**
 * Turns Face Landmarker output into where the student is facing and looking.
 *
 * - Head: yaw (left/right) and pitch (up/down) in degrees, from the 4×4 facial transformation
 *   matrix. MediaPipe stores it column-major. Only differences from the student's own baseline are
 *   used, so the sign convention and the webcam's angle don't matter.
 * - Eyes: from the blendshape scores (0 to 1). "Left" and "Right" in their names are the student's
 *   own eyes. Horizontal is positive when the student looks to their right; vertical is positive
 *   when they look up.
 */

import type { FaceBaseline } from "./types";

export interface HeadPose {
  yaw: number;
  pitch: number;
}

export interface Gaze {
  horizontal: number;
  vertical: number;
}

const DEG = 180 / Math.PI;

/** Yaw and pitch from a column-major 4×4 matrix, or null when it isn't one. */
export function headPoseFromMatrix(data: ArrayLike<number> | null | undefined): HeadPose | null {
  if (!data || data.length < 16) return null;
  // The third column of the rotation (normalized, in case the matrix carries a scale).
  const x = data[8], y = data[9], z = data[10];
  const length = Math.hypot(x, y, z);
  if (!length) return null;
  // R = Ry(yaw) · Rx(pitch) · Rz(roll): R[0][2] = x, R[1][2] = y, R[2][2] = z.
  const yaw = Math.atan2(x / length, z / length) * DEG;
  const pitch = Math.asin(Math.max(-1, Math.min(1, -y / length))) * DEG;
  return Number.isFinite(yaw) && Number.isFinite(pitch) ? { yaw, pitch } : null;
}

/** Eye direction from blendshape categories, or null when they are missing. */
export function gazeFromBlendshapes(
  categories: ReadonlyArray<{ categoryName: string; score: number }> | null | undefined,
): Gaze | null {
  if (!categories || categories.length === 0) return null;
  const score = new Map(categories.map(category => [category.categoryName, category.score]));
  if (!score.has("eyeLookOutLeft")) return null;
  const get = (name: string) => score.get(name) ?? 0;
  // Looking to their right: the right eye looks out, the left eye looks in.
  const towardRight = (get("eyeLookOutRight") + get("eyeLookInLeft")) / 2;
  const towardLeft = (get("eyeLookOutLeft") + get("eyeLookInRight")) / 2;
  const up = (get("eyeLookUpLeft") + get("eyeLookUpRight")) / 2;
  const down = (get("eyeLookDownLeft") + get("eyeLookDownRight")) / 2;
  return { horizontal: towardRight - towardLeft, vertical: up - down };
}

/** The median of each field, for a steady baseline from a short run of readings. */
export function medianOf(samples: readonly FaceBaseline[]): FaceBaseline | null {
  if (samples.length === 0) return null;
  const median = (key: keyof FaceBaseline) => {
    const sorted = samples.map(sample => sample[key]).sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  return { yaw: median("yaw"), pitch: median("pitch"), horizontal: median("horizontal"), vertical: median("vertical") };
}
