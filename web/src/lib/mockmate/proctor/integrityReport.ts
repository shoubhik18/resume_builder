import type { IntegrityRecord } from "./integrityLog";
import {
  SEVERITY,
  STRICT_STRIKE_LIMIT,
  type EndReason,
  type IntegrityEventKind,
  type IntegritySeverity,
  type ServerIntegrity,
} from "./types";

/**
 * One shape for the report's integrity section, from either source: the server's `integrity`
 * block (the record of truth), or the log this device kept when the server has none.
 */

export type ReportEventKind = IntegrityEventKind | "heartbeat_gap";

export interface IntegrityRow {
  id: string;
  kind: ReportEventKind;
  severity: IntegritySeverity;
  questionNumber: number | null;
  startedAt: string;
  durationMs: number | null;
}

export interface KindCount {
  kind: ReportEventKind;
  count: number;
  severity: IntegritySeverity;
}

export interface IntegrityView {
  source: "server" | "device";
  strictMode: boolean;
  /** Null when the device log can't tell. */
  faceCheckAvailable: boolean | null;
  endReason: EndReason | null;
  flagged: boolean;
  totalEvents: number;
  majorEvents: number;
  timeAwayMs: number;
  /** Serious kinds first, then by count. */
  byKind: KindCount[];
  events: IntegrityRow[];
  truncated: boolean;
}

export const EVENT_LABELS: Record<ReportEventKind, string> = {
  tab_hidden: "Left the interview tab",
  fullscreen_exit: "Left fullscreen",
  window_blur: "Switched to another window",
  second_screen: "Second screen connected",
  paste_blocked: "Tried to paste",
  copy_blocked: "Tried to copy",
  face_missing: "Face not visible",
  multiple_faces: "Another person in view",
  looking_away: "Looked away from the screen",
  head_turned: "Turned away from the screen",
  face_check_unavailable: "Face check couldn't run",
  heartbeat_gap: "Page stopped reporting",
};

export const END_REASON_LABELS: Record<EndReason, string> = {
  completed: "Completed",
  ended_by_user: "Ended early",
  terminated_for_violations: "Ended by strict mode",
};

/** The kinds that count as time away from the interview, as the server counts them. */
const TIME_AWAY: ReadonlySet<ReportEventKind> = new Set(["face_missing", "looking_away", "head_turned", "tab_hidden"]);

const RANK: Record<IntegritySeverity, number> = { major: 0, warning: 1, info: 2 };

function severityOf(kind: ReportEventKind): IntegritySeverity {
  return kind === "heartbeat_gap" ? "warning" : (SEVERITY[kind] ?? "info");
}

function sortKinds(counts: Iterable<[ReportEventKind, number]>): KindCount[] {
  return [...counts]
    .map(([kind, count]) => ({ kind, count, severity: severityOf(kind) }))
    .sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.count - a.count);
}

const byTime = (a: IntegrityRow, b: IntegrityRow) => a.startedAt.localeCompare(b.startedAt);

export function fromServer(integrity: ServerIntegrity): IntegrityView {
  const events = (integrity.events ?? [])
    .map(event => ({
      id: event.id,
      kind: event.kind,
      severity: event.severity ?? severityOf(event.kind),
      questionNumber: event.question_number,
      startedAt: event.started_at,
      durationMs: event.duration_ms,
    }))
    .sort(byTime);
  return {
    source: "server",
    strictMode: integrity.strict_mode,
    faceCheckAvailable: integrity.face_check_available,
    endReason: integrity.end_reason,
    flagged: integrity.flagged,
    totalEvents: integrity.total_events,
    majorEvents: integrity.major_events,
    timeAwayMs: integrity.time_away_ms,
    // The server's counts cover every event, also those beyond the 200 it returns.
    byKind: sortKinds(Object.entries(integrity.by_kind ?? {}) as Array<[ReportEventKind, number]>),
    events,
    truncated: Boolean(integrity.events_truncated),
  };
}

/**
 * From this device's log. The session's length isn't known here, so "flagged" uses the parts of the
 * server's rule that don't need it: ended by strict mode, or 3 or more serious events.
 */
export function fromDevice(record: IntegrityRecord): IntegrityView {
  const events = record.events
    .map(event => ({
      id: event.id,
      kind: event.kind,
      severity: SEVERITY[event.kind],
      questionNumber: event.questionNumber,
      startedAt: event.startedAt,
      durationMs: event.durationMs,
    }))
    .sort(byTime);
  const counts = new Map<ReportEventKind, number>();
  events.forEach(event => counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1));
  const majorEvents = events.filter(event => event.severity === "major").length;
  return {
    source: "device",
    strictMode: record.strictMode,
    faceCheckAvailable: events.some(event => event.kind === "face_check_unavailable") ? false : null,
    endReason: record.endReason ?? null,
    flagged: record.endReason === "terminated_for_violations" || majorEvents >= STRICT_STRIKE_LIMIT,
    totalEvents: events.length,
    majorEvents,
    timeAwayMs: events.reduce((sum, event) => (TIME_AWAY.has(event.kind) ? sum + (event.durationMs ?? 0) : sum), 0),
    byKind: sortKinds(counts),
    events,
    truncated: false,
  };
}

/** "4.3 s", "12 s", "2 min 5 s". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 60000) return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.round((ms % 60000) / 1000);
  return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
}
