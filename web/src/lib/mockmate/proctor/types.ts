/**
 * The integrity check's shared vocabulary. Kinds and field names match the MockMate service's
 * proctoring API (docs/mockmate-proctoring-api.md in the backend repo).
 */

export type IntegrityEventKind =
  | "face_missing"
  | "multiple_faces"
  | "tab_hidden"
  | "fullscreen_exit"
  | "second_screen"
  | "looking_away"
  | "head_turned"
  | "window_blur"
  | "paste_blocked"
  | "copy_blocked"
  | "face_check_unavailable";

export type IntegritySeverity = "info" | "warning" | "major";

/** Fixed per kind. The backend assigns the same values and never trusts one sent by the client. */
export const SEVERITY: Record<IntegrityEventKind, IntegritySeverity> = {
  face_missing: "major",
  multiple_faces: "major",
  tab_hidden: "major",
  fullscreen_exit: "major",
  second_screen: "major",
  looking_away: "warning",
  head_turned: "warning",
  window_blur: "warning",
  paste_blocked: "warning",
  copy_blocked: "info",
  face_check_unavailable: "info",
};

/** Where a blocked paste or copy happened. */
export type ClipboardTarget = "typed_answer" | "code_editor" | "question" | "page";

export interface IntegrityEvent {
  /** UUID; the backend's idempotency key. */
  id: string;
  kind: IntegrityEventKind;
  /** 1-based; null before the first question arrives. */
  questionNumber: number | null;
  /** ISO 8601, UTC. */
  startedAt: string;
  /** Null for one-off events (paste, copy) and for a span that is still going on. */
  durationMs: number | null;
  meta?: Record<string, unknown>;
}

/** What the browser guards report. The session turns these into events. */
export type GuardSignal =
  | { type: "hidden" }
  | { type: "visible" }
  | { type: "blur" }
  | { type: "focus" }
  | { type: "fullscreen-exit" }
  | { type: "fullscreen-enter" }
  | { type: "screen-extended" }
  | { type: "screen-single" }
  | { type: "paste-blocked"; target: ClipboardTarget; length: number }
  | { type: "copy-blocked"; target: ClipboardTarget }
  /** From the face check. `since` (epoch ms) is when the condition began, before the 2 s wait. */
  | { type: "face-missing"; since?: number }
  | { type: "face-back" }
  | { type: "faces-multiple"; since?: number }
  | { type: "faces-single" }
  | { type: "face-check-unavailable"; reason: FaceCheckFailure }
  /** From the attention check: eyes or head away from the screen for 3 s (5 s in coding). */
  | { type: "looking-away"; since: number; direction: GazeDirection }
  | { type: "looking-back" }
  | { type: "head-turned"; since: number; yawDeg: number; pitchDeg: number }
  | { type: "head-back" };

export type GazeDirection = "left" | "right" | "up" | "down";

/** The student's head angles and eye direction while looking at the screen, from the pre-join page. */
export interface FaceBaseline {
  yaw: number;
  pitch: number;
  horizontal: number;
  vertical: number;
}

/** Why the face check could not run. */
export type FaceCheckFailure = "model_load_failed" | "detect_failed";

/** Strict mode ends the round when this many separate major incidents have happened. */
export const STRICT_STRIKE_LIMIT = 3;

/** What the student chose on the pre-join page, and what it found. */
export interface ProctorSettings {
  strictMode: boolean;
  /** ISO 8601, UTC: when the student accepted the rules. */
  consentedAt: string;
  /** False when the face check could not load on the pre-join page. */
  faceCheckAvailable: boolean;
  /** Whether a second screen is connected; null where the browser can't tell (non-Chromium). */
  screenExtended: boolean | null;
  /** How the student faces the screen; null when it couldn't be measured (the room measures it then). */
  baseline: FaceBaseline | null;
}

/** Why a round ended, as sent with `end`. A round that finishes on its own is ended by the server. */
export type EndReason = "completed" | "ended_by_user" | "terminated_for_violations";

/** One event as the server returns it in a session's integrity block. */
export interface ServerIntegrityEvent {
  id: string;
  /** Includes "heartbeat_gap", which only the server records. */
  kind: IntegrityEventKind | "heartbeat_gap";
  severity: IntegritySeverity;
  question_number: number | null;
  started_at: string;
  duration_ms: number | null;
  meta?: Record<string, unknown> | null;
}

/** GET /api/v1/dashboard/session/{id} → `integrity`; null for a session without proctoring. */
export interface ServerIntegrity {
  strict_mode: boolean;
  face_check_available: boolean;
  consented_at: string | null;
  end_reason: EndReason | null;
  flagged: boolean;
  total_events: number;
  major_events: number;
  by_kind: Record<string, number>;
  time_away_ms: number;
  events: ServerIntegrityEvent[];
  events_truncated?: boolean;
}
