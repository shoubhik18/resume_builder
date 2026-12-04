import {
  SEVERITY,
  STRICT_STRIKE_LIMIT,
  type GuardSignal,
  type IntegrityEvent,
  type IntegrityEventKind,
} from "./types";

/**
 * Turns what the browser guards see into integrity events, strikes and warnings for one round.
 *
 * - Leaving the tab, leaving fullscreen and a second screen are spans: the event is recorded when the
 *   span starts (so it counts at once) and its duration is filled in when the span ends.
 * - A window blur is only recorded when it lasts 1 s or more and never turns into a hidden tab, so a
 *   browser prompt or a quick click elsewhere is not a warning, and a tab switch is not counted twice.
 * - Each major event is a strike, but majors starting within 2 s of the last strike are one incident:
 *   switching tabs also leaves fullscreen, and that is one thing the student did, not two.
 * - A missing face and a second person are spans too, dated from when the face check first saw them.
 *   A missing face also sets `faceMissing`, which the rooms use to block answering.
 * - Looking away and a turned head are warning spans (not strikes), carrying the direction or the
 *   angles from the student's baseline.
 * - A burst of blocked pastes or copies is one event.
 * - In strict mode the third strike ends the round. After that, and after `finish`, signals are ignored.
 *
 * There are no timers: the clock is only read when a signal arrives, so tests drive it with a fake one.
 */

export interface ProctorSessionOptions {
  strictMode: boolean;
  /** False when the round opens out of fullscreen (the overlay asks the student to return). */
  initialFullscreen?: boolean;
  now?: () => number;
  newId?: () => string;
  blurMinMs?: number;
  incidentWindowMs?: number;
  repeatWindowMs?: number;
}

export interface ProctorState {
  strictMode: boolean;
  events: readonly IntegrityEvent[];
  strikes: number;
  /** The latest recorded event, shown as a warning until dismissed. */
  notice: IntegrityEvent | null;
  fullscreen: boolean;
  /** No face for 2 s or more; the room blocks answering until the face is back. */
  faceMissing: boolean;
  /** Strict mode reached its strike limit; the room ends the round. */
  terminated: boolean;
}

export interface ProctorSession {
  getState(): ProctorState;
  subscribe(listener: () => void): () => void;
  signal(signal: GuardSignal): void;
  setQuestion(questionNumber: number | null): void;
  dismissNotice(): void;
  /** Closes every open span at the current time and ignores later signals. */
  finish(): void;
}

type SpanKind = Extract<
  IntegrityEventKind,
  "tab_hidden" | "fullscreen_exit" | "second_screen" | "face_missing" | "multiple_faces" | "looking_away" | "head_turned"
>;

interface OpenSpan {
  eventId: string;
  startedAt: number;
}

function defaultId(): string {
  return globalThis.crypto.randomUUID();
}

export function createProctorSession(options: ProctorSessionOptions): ProctorSession {
  const now = options.now ?? Date.now;
  const newId = options.newId ?? defaultId;
  const blurMinMs = options.blurMinMs ?? 1000;
  const incidentWindowMs = options.incidentWindowMs ?? 2000;
  const repeatWindowMs = options.repeatWindowMs ?? 2000;

  let state: ProctorState = {
    strictMode: options.strictMode,
    events: [],
    strikes: 0,
    notice: null,
    fullscreen: options.initialFullscreen ?? true,
    faceMissing: false,
    terminated: false,
  };
  const listeners = new Set<() => void>();
  const spans = new Map<SpanKind, OpenSpan>();
  const lastOneOff = new Map<IntegrityEventKind, number>();
  let blurStartedAt: number | null = null;
  let questionNumber: number | null = null;
  let lastStrikeAt: number | null = null;
  let finished = false;

  function commit(next: ProctorState): void {
    if (next === state) return;
    state = next;
    listeners.forEach(listener => listener());
  }

  /** Builds the state with one more recorded event: strike, notice and strict-mode end included. */
  function withEvent(
    from: ProctorState,
    kind: IntegrityEventKind,
    at: number,
    durationMs: number | null,
    meta?: Record<string, unknown>,
  ): { next: ProctorState; event: IntegrityEvent } {
    const event: IntegrityEvent = {
      id: newId(),
      kind,
      questionNumber,
      startedAt: new Date(at).toISOString(),
      durationMs,
      ...(meta ? { meta } : {}),
    };
    let strikes = from.strikes;
    if (SEVERITY[kind] === "major" && (lastStrikeAt === null || at - lastStrikeAt >= incidentWindowMs)) {
      strikes += 1;
      lastStrikeAt = at;
    }
    const terminated = from.terminated || (from.strictMode && strikes >= STRICT_STRIKE_LIMIT);
    return {
      next: { ...from, events: [...from.events, event], strikes, notice: event, terminated },
      event,
    };
  }

  /** `at` is when the span began; the face check reports it from before its 2 s wait. */
  function openSpan(from: ProctorState, kind: SpanKind, at = now(), meta?: Record<string, unknown>): ProctorState {
    if (spans.has(kind)) return from;
    const { next, event } = withEvent(from, kind, at, null, meta);
    spans.set(kind, { eventId: event.id, startedAt: at });
    return next;
  }

  function closeSpan(from: ProctorState, kind: SpanKind, at = now()): ProctorState {
    const span = spans.get(kind);
    if (!span) return from;
    spans.delete(kind);
    const durationMs = Math.max(0, at - span.startedAt);
    return {
      ...from,
      events: from.events.map(event => (event.id === span.eventId ? { ...event, durationMs } : event)),
    };
  }

  function oneOff(from: ProctorState, kind: IntegrityEventKind, meta: Record<string, unknown>): ProctorState {
    const at = now();
    const last = lastOneOff.get(kind);
    if (last !== undefined && at - last < repeatWindowMs) return from;
    lastOneOff.set(kind, at);
    return withEvent(from, kind, at, null, meta).next;
  }

  function apply(signal: GuardSignal): ProctorState {
    const from = state;
    switch (signal.type) {
      case "hidden":
        blurStartedAt = null;
        return openSpan(from, "tab_hidden");
      case "visible":
        return closeSpan(from, "tab_hidden");
      case "blur":
        if (!spans.has("tab_hidden") && blurStartedAt === null) blurStartedAt = now();
        return from;
      case "focus": {
        if (blurStartedAt === null) return from;
        const startedAt = blurStartedAt;
        blurStartedAt = null;
        const durationMs = now() - startedAt;
        if (durationMs < blurMinMs) return from;
        return withEvent(from, "window_blur", startedAt, durationMs).next;
      }
      case "fullscreen-exit":
        return openSpan(from.fullscreen ? { ...from, fullscreen: false } : from, "fullscreen_exit");
      case "fullscreen-enter":
        return closeSpan(from.fullscreen ? from : { ...from, fullscreen: true }, "fullscreen_exit");
      case "screen-extended":
        return openSpan(from, "second_screen");
      case "screen-single":
        return closeSpan(from, "second_screen");
      case "paste-blocked":
        return oneOff(from, "paste_blocked", { target: signal.target, length: signal.length });
      case "copy-blocked":
        return oneOff(from, "copy_blocked", { target: signal.target });
      case "face-missing":
        return openSpan(from.faceMissing ? from : { ...from, faceMissing: true }, "face_missing", signal.since ?? now());
      case "face-back":
        return closeSpan(from.faceMissing ? { ...from, faceMissing: false } : from, "face_missing");
      case "faces-multiple":
        return openSpan(from, "multiple_faces", signal.since ?? now());
      case "faces-single":
        return closeSpan(from, "multiple_faces");
      case "face-check-unavailable":
        return oneOff(from, "face_check_unavailable", { reason: signal.reason });
      case "looking-away":
        return openSpan(from, "looking_away", signal.since, { direction: signal.direction });
      case "looking-back":
        return closeSpan(from, "looking_away");
      case "head-turned":
        return openSpan(from, "head_turned", signal.since, { yaw_deg: signal.yawDeg, pitch_deg: signal.pitchDeg });
      case "head-back":
        return closeSpan(from, "head_turned");
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signal(signal) {
      if (finished || state.terminated) return;
      commit(apply(signal));
    },
    setQuestion(value) {
      questionNumber = value;
    },
    dismissNotice() {
      if (state.notice) commit({ ...state, notice: null });
    },
    finish() {
      if (finished) return;
      finished = true;
      blurStartedAt = null;
      const at = now();
      let next = state;
      for (const kind of [...spans.keys()]) next = closeSpan(next, kind, at);
      commit(next);
    },
  };
}
