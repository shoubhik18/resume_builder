import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { InterviewType } from "../interview/types";
import { startBrowserGuards } from "./browserGuards";
import { startFaceTracker } from "./faceTracker";
import { sendIntegrityBatch } from "./integrityApi";
import { saveIntegrityRecord } from "./integrityLog";
import { createIntegritySync, type IntegritySync } from "./integritySync";
import { createAttentionMonitor } from "./attentionMonitor";
import { createPresenceMonitor } from "./presenceMonitor";
import { createProctorSession, type ProctorState } from "./proctorSession";
import type { ProctorSettings } from "./types";

/**
 * Runs the integrity check for one room.
 *
 * - While `active`, the browser guards run and their signals feed one proctor session. With a
 *   `stream`, the face check runs too: no face for 2 s sets `faceMissing`, a second person is
 *   recorded, and a face check that cannot load is noted once. The attention check records looking
 *   away or a turned head (3 s, or 5 s in coding), measured against the pre-join baseline.
 * - Every change is saved to the integrity log once the session ID is known; events from before
 *   that are saved as soon as it arrives. With a `type`, events are also sent to the server
 *   (integritySync): a batch every 15 s, and a final one when the round ends or the tab closes.
 * - When strict mode reaches its limit, `onTerminate` is called once; the room ends the round.
 * - When the round stops being active, open spans are closed and fullscreen is left, so the report
 *   opens in a normal window.
 * - Escape is held with the Keyboard Lock API while in fullscreen (Chromium only): a long press
 *   still leaves, but a stray tap does not.
 *
 * React StrictMode runs the unmount clean-up and the effect again straight away. The clean-up only
 * schedules the final finish, and the second run cancels it, as in InterviewRoom.
 */

/** How long a look away must last before it is recorded. */
const SPOKEN_HOLD_MS = 3000;
const CODING_HOLD_MS = 5000;
/** Looking down is ignored this long after a key press (the student is typing). */
const TYPING_GRACE_MS = 1500;

interface KeyboardLock {
  lock(keys?: string[]): Promise<void>;
  unlock(): void;
}

function keyboardLock(): KeyboardLock | undefined {
  if (typeof navigator === "undefined") return undefined;
  const keyboard = (navigator as Navigator & { keyboard?: Partial<KeyboardLock> }).keyboard;
  return typeof keyboard?.lock === "function" && typeof keyboard.unlock === "function"
    ? (keyboard as KeyboardLock)
    : undefined;
}

function inFullscreen(): boolean {
  return typeof document !== "undefined" && document.fullscreenElement != null;
}

function leaveFullscreen(): void {
  if (!inFullscreen()) return;
  try {
    void document.exitFullscreen?.()?.catch(() => {});
  } catch {
    // Already left.
  }
}

export interface UseProctorArgs {
  settings: ProctorSettings;
  /** False once the round has finished. */
  active: boolean;
  sessionId: string | null;
  questionNumber: number | null;
  /** The camera stream to run the face check on; without one, only the browser checks run. */
  stream?: MediaStream | null;
  /** The round's type; with it (and a session ID) events are sent to the server. */
  type?: InterviewType;
  onTerminate(): void;
}

export interface UseProctorResult {
  state: ProctorState;
  /** Call from a click handler: browsers only allow fullscreen after a user gesture. */
  returnToFullscreen(): Promise<void>;
  dismissNotice(): void;
}

export function useProctor({
  settings,
  active,
  sessionId,
  questionNumber,
  stream = null,
  type,
  onTerminate,
}: UseProctorArgs): UseProctorResult {
  const [session] = useState(() =>
    createProctorSession({ strictMode: settings.strictMode, initialFullscreen: inFullscreen() }),
  );
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const onTerminateRef = useRef(onTerminate);
  onTerminateRef.current = onTerminate;
  const terminated = useRef(false);
  const pendingFinish = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sync = useRef<IntegritySync | null>(null);

  // Sends the events to the server once the session exists.
  useEffect(() => {
    if (!type || !sessionId) return;
    const created = createIntegritySync({
      send: (events, options) => sendIntegrityBatch(type, sessionId, events, options),
    });
    sync.current = created;
    const follow = () => created.update(session.getState().events);
    follow();
    const unsubscribe = session.subscribe(follow);
    // The tab is closing: close the open spans and send everything while the page still can.
    const onPageHide = () => {
      session.finish();
      follow();
      void created.flush({ final: true });
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", onPageHide);
      follow();
      void created.flush({ final: true });
      if (sync.current === created) sync.current = null;
    };
  }, [session, type, sessionId]);

  useEffect(() => {
    session.setQuestion(questionNumber);
  }, [session, questionNumber]);

  // The guards run only while the round is active.
  useEffect(() => {
    if (!active) return;
    return startBrowserGuards(signal => session.signal(signal));
  }, [session, active]);

  // The face and attention checks, while the round is active and the camera is there.
  const coding = type === "coding";
  const baseline = settings.baseline;
  useEffect(() => {
    if (!active || !stream) return;
    const presence = createPresenceMonitor();
    // Typing means looking at the keyboard, in the coding round and in a spoken round's typed answer:
    // looking down is ignored just after a key press.
    let lastKeyAt = 0;
    const onKey = () => {
      lastKeyAt = Date.now();
    };
    window.addEventListener("keydown", onKey, true);
    const attention = createAttentionMonitor({
      baseline,
      holdMs: coding ? CODING_HOLD_MS : SPOKEN_HOLD_MS,
      ignoreVertical: () => Date.now() - lastKeyAt < TYPING_GRACE_MS,
    });
    const stop = startFaceTracker(stream, {
      onReading: reading => {
        presence.update(reading.faces, reading.at).forEach(signal => session.signal(signal));
        attention.update(reading).forEach(signal => session.signal(signal));
      },
      onUnavailable: reason => session.signal({ type: "face-check-unavailable", reason }),
    });
    return () => {
      stop();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [session, active, stream, coding, baseline]);

  // When the round finishes: close open spans, send what's left, and leave fullscreen.
  useEffect(() => {
    if (active) return;
    session.finish();
    sync.current?.update(session.getState().events);
    void sync.current?.flush({ final: true });
    leaveFullscreen();
  }, [session, active]);

  // On a real unmount, do the same (deferred, so StrictMode's rehearsal does not end the round).
  useEffect(() => {
    if (pendingFinish.current !== null) {
      clearTimeout(pendingFinish.current);
      pendingFinish.current = null;
    }
    return () => {
      pendingFinish.current = setTimeout(() => {
        pendingFinish.current = null;
        session.finish();
        leaveFullscreen();
      }, 0);
    };
  }, [session]);

  useEffect(() => {
    if (!active || !state.fullscreen) return;
    const keyboard = keyboardLock();
    if (!keyboard) return;
    keyboard.lock(["Escape"]).catch(() => {});
    return () => {
      try {
        keyboard.unlock();
      } catch {
        // Nothing was locked.
      }
    };
  }, [active, state.fullscreen]);

  useEffect(() => {
    if (!sessionId) return;
    saveIntegrityRecord({
      sessionId,
      strictMode: settings.strictMode,
      consentedAt: settings.consentedAt,
      ...(state.terminated ? { endReason: "terminated_for_violations" as const } : {}),
      events: [...state.events],
    });
  }, [sessionId, settings.strictMode, settings.consentedAt, state.events, state.terminated]);

  useEffect(() => {
    if (!state.terminated || terminated.current) return;
    terminated.current = true;
    onTerminateRef.current();
  }, [state.terminated]);

  const returnToFullscreen = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // Refused: the overlay stays and the student can try again.
    }
  }, []);

  const dismissNotice = useCallback(() => session.dismissNotice(), [session]);

  return { state, returnToFullscreen, dismissNotice };
}
