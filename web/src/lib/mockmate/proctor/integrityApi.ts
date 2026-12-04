import { api } from "../api";
import type { ProctoringStart } from "../interview/interviewApi";
import type { InterviewType } from "../interview/types";
import type { IntegrityEvent, ProctorSettings } from "./types";

/** The `proctoring` object sent with the start request. */
export function proctoringStart(settings: ProctorSettings): ProctoringStart {
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return {
    consented_at: settings.consentedAt,
    strict_mode: settings.strictMode,
    face_check_available: settings.faceCheckAvailable,
    client: { user_agent: userAgent.slice(0, 512), screen_extended: settings.screenExtended },
  };
}

export interface BatchResult {
  accepted: number;
  duplicates: number;
}

/**
 * POST /api/v1/interview/{type}/{session_id}/integrity-events.
 * An empty `events` list is the heartbeat. Errors throw ApiError with the HTTP status.
 */
export function sendIntegrityBatch(
  type: InterviewType,
  sessionId: string,
  events: readonly IntegrityEvent[],
  options: { keepalive?: boolean } = {},
): Promise<BatchResult> {
  return api<BatchResult>(`/api/v1/interview/${type}/${sessionId}/integrity-events`, {
    method: "POST",
    body: {
      sent_at: new Date().toISOString(),
      events: events.map(event => ({
        id: event.id,
        kind: event.kind,
        question_number: event.questionNumber,
        started_at: event.startedAt,
        duration_ms: event.durationMs,
        ...(event.meta ? { meta: event.meta } : {}),
      })),
    },
    timeoutMs: 15000,
    keepalive: options.keepalive,
  });
}
