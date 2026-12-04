import { ApiError } from "../api";
import type { IntegrityEvent, IntegrityEventKind } from "./types";

/**
 * Sends a round's integrity events to the server, a batch every 15 s.
 *
 * - Only finished events are sent. The server ignores an event ID it already has, so a span sent
 *   while still open would keep a null duration for good: spans wait until they have a duration.
 *   One-off events go at once.
 * - A batch goes every interval even when there is nothing new: the empty batch is the heartbeat
 *   the server uses to notice when the page stopped reporting.
 * - At most 50 events per batch; the rest follow in the next one.
 * - 429, a network error or a timeout: the events stay and go with the next batch.
 *   422: the batch is dropped (the server will never take it). 404 or 409: the server will not
 *   take any more for this session, so sending stops.
 * - `flush({ final: true })` stops the timer and sends everything left with keepalive, so it gets
 *   through even while the page is closing.
 */

const SPAN_KINDS: ReadonlySet<IntegrityEventKind> = new Set([
  "tab_hidden",
  "fullscreen_exit",
  "second_screen",
  "face_missing",
  "multiple_faces",
  "looking_away",
  "head_turned",
]);

export const MAX_BATCH = 50;

/** Whether the event will not change any more. */
export function isFinal(event: IntegrityEvent): boolean {
  return !SPAN_KINDS.has(event.kind) || event.durationMs !== null;
}

export interface IntegritySyncOptions {
  send(events: IntegrityEvent[], options: { keepalive: boolean }): Promise<unknown>;
  intervalMs?: number;
}

export interface IntegritySync {
  /** The session's current events; call whenever they change. */
  update(events: readonly IntegrityEvent[]): void;
  /** Sends what is ready now. With `final`, also stops the timer and sends everything left. */
  flush(options?: { final?: boolean }): Promise<void>;
  /** Stops the timer; nothing more is sent. */
  stop(): void;
}

type Outcome = "sent" | "retry" | "stop";

export function createIntegritySync(options: IntegritySyncOptions): IntegritySync {
  const intervalMs = options.intervalMs ?? 15000;
  let events: readonly IntegrityEvent[] = [];
  const done = new Set<string>();
  let stopped = false;
  let inFlight: Promise<Outcome> | null = null;

  const ready = () => events.filter(event => isFinal(event) && !done.has(event.id));

  async function sendOnce(keepalive: boolean): Promise<Outcome> {
    const batch = ready().slice(0, MAX_BATCH);
    try {
      await options.send(batch, { keepalive });
      batch.forEach(event => done.add(event.id));
      return "sent";
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      if (status === 422) {
        batch.forEach(event => done.add(event.id));
        return "sent";
      }
      if (status === 404 || status === 409) {
        stopped = true;
        return "stop";
      }
      return "retry";
    }
  }

  /** One send at a time: a second caller waits for the one in flight. */
  async function send(keepalive: boolean): Promise<Outcome> {
    while (inFlight) await inFlight;
    if (stopped) return "stop";
    inFlight = sendOnce(keepalive);
    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  const timer = setInterval(() => {
    if (!stopped && !inFlight) void send(false);
  }, intervalMs);

  return {
    update(next) {
      events = next;
    },

    async flush({ final = false } = {}) {
      if (final) clearInterval(timer);
      if (stopped) return;
      // A final flush sends batch after batch until everything is out (or the server refuses).
      do {
        const outcome = await send(final);
        if (outcome !== "sent") break;
      } while (final && ready().length > 0);
      if (final) stopped = true;
    },

    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
