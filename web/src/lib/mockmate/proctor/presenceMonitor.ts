import type { GuardSignal } from "./types";

/**
 * Turns face counts from the camera into presence changes.
 *
 * - "face-missing" fires once no face has been seen for `missingAfterMs`, carrying when the face was
 *   last seen, so the recorded span starts there and not 2 s late. "face-back" fires on the first
 *   reading with a face again: the round resumes at once.
 * - "faces-multiple" and "faces-single" work the same way for two or more faces.
 *
 * One bad frame never fires anything: the condition has to hold for the whole window.
 */

export type PresenceSignal = Extract<
  GuardSignal,
  { type: "face-missing" } | { type: "face-back" } | { type: "faces-multiple" } | { type: "faces-single" }
>;

export interface PresenceMonitorOptions {
  missingAfterMs?: number;
  multipleAfterMs?: number;
}

export interface PresenceMonitor {
  /** One reading: how many faces were found, at `at` (epoch ms). Returns the changes it caused. */
  update(faces: number, at: number): PresenceSignal[];
}

export function createPresenceMonitor(options: PresenceMonitorOptions = {}): PresenceMonitor {
  const missingAfterMs = options.missingAfterMs ?? 2000;
  const multipleAfterMs = options.multipleAfterMs ?? 2000;
  let noFaceSince: number | null = null;
  let manySince: number | null = null;
  let missing = false;
  let multiple = false;

  return {
    update(faces, at) {
      const out: PresenceSignal[] = [];

      if (faces >= 2) {
        manySince ??= at;
        if (!multiple && at - manySince >= multipleAfterMs) {
          multiple = true;
          out.push({ type: "faces-multiple", since: manySince });
        }
      } else {
        manySince = null;
        if (multiple) {
          multiple = false;
          out.push({ type: "faces-single" });
        }
      }

      if (faces === 0) {
        noFaceSince ??= at;
        if (!missing && at - noFaceSince >= missingAfterMs) {
          missing = true;
          out.push({ type: "face-missing", since: noFaceSince });
        }
      } else {
        noFaceSince = null;
        if (missing) {
          missing = false;
          out.push({ type: "face-back" });
        }
      }

      return out;
    },
  };
}
