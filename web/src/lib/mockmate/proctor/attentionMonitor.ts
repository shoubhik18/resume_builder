import { medianOf, type Gaze, type HeadPose } from "./headPose";
import type { FaceBaseline, GazeDirection, GuardSignal } from "./types";

/**
 * Notices a student looking away from the screen, from head angles and eye direction.
 *
 * - Everything is measured against the student's baseline: how they face the screen normally (from
 *   the pre-join page). Without one, the first readings of the round are used.
 * - Head turned: more than 25° left/right or 20° up/down. Looking away: the eyes clearly off to a
 *   side, with the head still facing the screen. A turned head wins, so one look is one event.
 * - Either must last `holdMs` (3 s in spoken rounds, 5 s in coding). A quick glance back (under
 *   0.4 s) doesn't restart the clock, so a single noisy frame can't hide a long look away.
 * - `ignoreVertical()` lets the room ignore looking down while the student types (code, or a typed answer).
 * - No face in a reading ends both: the presence check reports a missing face instead.
 */

export type AttentionSignal = Extract<
  GuardSignal,
  { type: "looking-away" } | { type: "looking-back" } | { type: "head-turned" } | { type: "head-back" }
>;

export interface AttentionReading {
  at: number;
  pose: HeadPose | null;
  gaze: Gaze | null;
}

export interface AttentionOptions {
  baseline: FaceBaseline | null;
  holdMs: number;
  ignoreVertical?: () => boolean;
  yawLimit?: number;
  pitchLimit?: number;
  gazeLimit?: number;
  graceMs?: number;
  calibrationReadings?: number;
}

export interface AttentionMonitor {
  update(reading: AttentionReading): AttentionSignal[];
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export function createAttentionMonitor(options: AttentionOptions): AttentionMonitor {
  const yawLimit = options.yawLimit ?? 25;
  const pitchLimit = options.pitchLimit ?? 20;
  const gazeLimit = options.gazeLimit ?? 0.35;
  const graceMs = options.graceMs ?? 400;
  const calibrationReadings = options.calibrationReadings ?? 12;
  const ignoreVertical = options.ignoreVertical ?? (() => false);

  let baseline = options.baseline;
  const samples: FaceBaseline[] = [];

  // Head: when it turned (null when facing the screen), when it was last seen turned, and whether reported.
  let headSince: number | null = null;
  let headSeen = 0;
  let headActive = false;
  // Eyes: the same, plus the direction the look started in.
  let gazeSince: number | null = null;
  let gazeSeen = 0;
  let gazeActive = false;
  let gazeDirection: GazeDirection | null = null;

  function endHead(out: AttentionSignal[]) {
    headSince = null;
    if (headActive) out.push({ type: "head-back" });
    headActive = false;
  }

  function endGaze(out: AttentionSignal[]) {
    gazeSince = null;
    gazeDirection = null;
    if (gazeActive) out.push({ type: "looking-back" });
    gazeActive = false;
  }

  function direction(gaze: Gaze, base: FaceBaseline, vertical: boolean): GazeDirection | null {
    const dh = gaze.horizontal - base.horizontal;
    const dv = vertical ? gaze.vertical - base.vertical : 0;
    if (Math.abs(dh) >= Math.abs(dv)) {
      if (Math.abs(dh) > gazeLimit) return dh > 0 ? "right" : "left";
      return null;
    }
    if (dv < -gazeLimit) return "down";
    if (dv > gazeLimit) return "up";
    return Math.abs(dh) > gazeLimit ? (dh > 0 ? "right" : "left") : null;
  }

  return {
    update({ at, pose, gaze }) {
      const out: AttentionSignal[] = [];

      if (!pose || !gaze) {
        endHead(out);
        endGaze(out);
        return out;
      }

      if (!baseline) {
        samples.push({ yaw: pose.yaw, pitch: pose.pitch, horizontal: gaze.horizontal, vertical: gaze.vertical });
        if (samples.length >= calibrationReadings) baseline = medianOf(samples);
        return out;
      }

      const vertical = !ignoreVertical();
      const dyaw = pose.yaw - baseline.yaw;
      const dpitch = pose.pitch - baseline.pitch;
      const headAway = Math.abs(dyaw) > yawLimit || (vertical && Math.abs(dpitch) > pitchLimit);
      const look = headAway ? null : direction(gaze, baseline, vertical);

      if (headAway) {
        headSeen = at;
        headSince ??= at;
        if (gazeSince !== null) endGaze(out);
        if (!headActive && at - headSince >= options.holdMs) {
          headActive = true;
          out.push({ type: "head-turned", since: headSince, yawDeg: round1(dyaw), pitchDeg: round1(dpitch) });
        }
        return out;
      }
      if (headSince !== null && at - headSeen > graceMs) endHead(out);

      if (look) {
        gazeSeen = at;
        gazeSince ??= at;
        gazeDirection ??= look;
        if (!gazeActive && headSince === null && at - gazeSince >= options.holdMs) {
          gazeActive = true;
          out.push({ type: "looking-away", since: gazeSince, direction: gazeDirection });
        }
      } else if (gazeSince !== null && at - gazeSeen > graceMs) {
        endGaze(out);
      }
      return out;
    },
  };
}
