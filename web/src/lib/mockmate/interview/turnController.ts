/*
 * The turn controller: everything with side effects in a spoken round (ROOM-4, ROOM-5, TURN-1 to
 * TURN-9, CAP-1 to CAP-3, VOICE-1, VOICE-2, VOICE-5). It owns the interviewer's voice, the live
 * captions, the level meter and silence detector, the answer recording and the API calls, and turns
 * what they report into events for the pure reducer in turnMachine.ts. The React room only renders
 * `getState()` and calls the action methods.
 *
 * Rules it follows from the reducer's contract:
 *  - Every asynchronous piece of work captures `state.attempt` when it starts and puts that value on
 *    the events it dispatches later, so results from a discarded attempt are ignored.
 *  - Whenever the phase or the attempt changes, the previous attempt's audio work (voice, meter,
 *    captions, recording) is stopped before the new phase starts its own.
 *  - The last caption text is dispatched as a CAPTION before ANSWER_ENDED, so the CAP-3 fallback
 *    sees every word captured.
 *  - Retry never repeats a submit that already succeeded (`state.submitted`).
 *  - Scores and AI text from the API are never stored: only the fields below are read.
 *  - After `dispose()` nothing is dispatched and nothing navigates.
 */

import type {
  NextQuestionBody,
  NextQuestionResponse,
  SpokenStartResponse,
  SubmitAnswerBody,
  SubmitAnswerResponse,
  TranscribeResponse,
} from "./interviewApi";
import type { EndReason } from "../proctor/types";
import type { LiveCaptions } from "./liveCaptions";
import type { Speaker } from "./speaker";
import {
  initialTurnState,
  spokenQuestion,
  turnReducer,
  type TurnEvent,
  type TurnState,
} from "./turnMachine";

export type SilenceEventName =
  | "speech-started"
  | "silence-hint"
  | "hint-cleared"
  | "answer-ended"
  | "no-speech-prompt"
  | "max-reached";

export interface DetectorLike {
  update(rms: number, nowMs: number): SilenceEventName | null;
  reset(): void;
}

export interface RecordingLike {
  stop(): Promise<Blob>;
  cancel(): void;
}

export interface MeterLike {
  stop(): void;
}

export interface CaptionHandlers {
  onUpdate(finalText: string, interimText: string): void;
  onUnavailable(): void;
}

export interface TurnDeps {
  api: {
    start(): Promise<SpokenStartResponse>;
    submit(sessionId: string, body: SubmitAnswerBody): Promise<SubmitAnswerResponse>;
    next(sessionId: string, body: NextQuestionBody): Promise<NextQuestionResponse>;
    end(sessionId: string, reason: EndReason): Promise<void>;
    transcribe(blob: Blob): Promise<TranscribeResponse>;
  };
  speaker: Pick<Speaker, "speak" | "stop">;
  createCaptions(handlers: CaptionHandlers): LiveCaptions;
  /** A new detector for each answer, so calibration and the clocks start fresh (TURN-3). */
  createDetector(): DetectorLike;
  startMeter(onLevel: (rms: number) => void): MeterLike;
  startRecording(): RecordingLike;
  navigate(path: string): void;
  onStartFailed(message: string): void;
  now?: () => number;
}

/** What the room renders: the reducer's state plus whether live captions cannot work (CAP-4). */
export type ControllerState = TurnState & { captionsUnavailable: boolean };

export interface TurnController {
  getState(): ControllerState;
  /** The server's session ID once the interview has started; null before. */
  getSessionId(): string | null;
  subscribe(listener: () => void): () => void;
  start(): Promise<void>;
  /** "I'm done" (TURN-4). */
  finishAnswer(): void;
  /** "Start answering" after a voice failure or a camera pause. */
  startAnswer(): void;
  /** "Answer again" after "We didn't catch that." (TURN-7). */
  answerAgain(): void;
  repeatQuestion(): void;
  typeInstead(): void;
  submitTyped(text: string): void;
  retrySubmit(): void;
  /** Reports the camera's current state; repeats are ignored. */
  cameraChanged(live: boolean): void;
  /**
   * Ends the interview on the server (ignoring a failure) and opens the report (ROOM-6). Only the
   * student or strict mode ends a round this way, so the reason defaults to "ended_by_user"; a round
   * that finishes on its last answer is ended by the server.
   */
  end(reason?: EndReason): Promise<void>;
  /** Stops all audio work and ignores every later result. Safe to call more than once. */
  dispose(): void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createTurnController(deps: TurnDeps): TurnController {
  const now = deps.now ?? (() => performance.now());

  let state: TurnState = initialTurnState;
  let captionsUnavailable = false;
  let snapshot: ControllerState = { ...state, captionsUnavailable };
  const listeners = new Set<() => void>();

  let disposed = false;
  let started = false;
  let ending = false;
  let sessionId: string | null = null;
  let lastCameraLive = true;
  /** The submit call said the interview is complete; kept so a Retry can still finish. */
  let completedAfterSubmit = false;

  // Work belonging to the current attempt.
  let meter: MeterLike | null = null;
  let recording: RecordingLike | null = null;
  let listeningAttempt = -1;

  const captions = deps.createCaptions({
    onUpdate(finalText, interimText) {
      if (!disposed && listeningAttempt >= 0) {
        dispatch({ type: "CAPTION", attempt: listeningAttempt, finalText, interimText });
      }
    },
    onUnavailable() {
      captionsUnavailable = true;
      refresh();
    },
  });
  if (!captions.supported) captionsUnavailable = true;
  snapshot = { ...state, captionsUnavailable };

  function refresh(): void {
    snapshot = { ...state, captionsUnavailable };
    listeners.forEach((listener) => listener());
  }

  /** Stops the voice, meter, captions and recording of the attempt that just ended. */
  function stopAttemptWork(): void {
    deps.speaker.stop();
    meter?.stop();
    meter = null;
    captions.stop();
    recording?.cancel();
    recording = null;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stopAttemptWork();
    listeners.clear();
  }

  function dispatch(event: TurnEvent): void {
    if (disposed) return;
    const previous = state;
    const next = turnReducer(previous, event);
    if (next === previous) return;
    state = next;
    if (next.phase !== previous.phase || next.attempt !== previous.attempt) stopAttemptWork();
    refresh();
    enter(previous, next);
  }

  /** Starts the work the phase that was just entered needs. */
  function enter(previous: TurnState, next: TurnState): void {
    if (next.phase === previous.phase && next.attempt === previous.attempt) return;
    switch (next.phase) {
      case "speaking":
        speak(next);
        break;
      case "listening":
        beginListening(next.attempt);
        break;
      case "submitting":
        if (previous.phase !== "submitting") void runSubmit(next.attempt);
        break;
      case "finished":
        if (sessionId) deps.navigate(`/report/${encodeURIComponent(sessionId)}`);
        break;
      default:
        break;
    }
  }

  function speak(current: TurnState): void {
    const attempt = current.attempt;
    void deps.speaker.speak(spokenQuestion(current.question, current.questionNumber)).then((outcome) => {
      if (disposed) return;
      if (outcome === "ended") dispatch({ type: "SPEECH_ENDED", attempt });
      else if (outcome === "failed") dispatch({ type: "SPEECH_FAILED", attempt });
    });
  }

  function beginListening(attempt: number): void {
    listeningAttempt = attempt;
    const detector = deps.createDetector();
    try {
      recording = deps.startRecording();
    } catch {
      recording = null; // The caption text still gives a fallback answer.
    }
    captions.start();
    try {
      meter = deps.startMeter((rms) => onLevel(detector, attempt, rms));
    } catch {
      meter = null; // No automatic end of answer; "I'm done" still works.
    }
  }

  function onLevel(detector: DetectorLike, attempt: number, rms: number): void {
    if (disposed || state.phase !== "listening" || state.attempt !== attempt) return;
    const event = detector.update(rms, now());
    switch (event) {
      case "silence-hint":
        dispatch({ type: "SILENCE_HINT", attempt });
        break;
      case "hint-cleared":
        dispatch({ type: "HINT_CLEARED", attempt });
        break;
      case "no-speech-prompt":
        dispatch({ type: "NO_SPEECH_PROMPT", attempt });
        break;
      case "answer-ended":
      case "max-reached":
        void endAnswer(attempt);
        break;
      default:
        break;
    }
  }

  async function endAnswer(attempt: number): Promise<void> {
    if (disposed || state.phase !== "listening" || state.attempt !== attempt) return;
    // Keep the recording out of the generic clean-up: it is needed for the transcription.
    const active = recording;
    recording = null;
    const caption = captions.text();
    if (caption) dispatch({ type: "CAPTION", attempt, finalText: caption, interimText: "" });
    captions.stop();
    meter?.stop();
    meter = null;
    dispatch({ type: "ANSWER_ENDED", attempt });

    const stale = () => disposed || state.attempt !== attempt || state.phase !== "transcribing";
    if (stale()) {
      active?.cancel();
      return;
    }
    let result: TranscribeResponse | null = null;
    try {
      const blob = active ? await active.stop() : null;
      if (stale()) return;
      if (blob && blob.size > 0) result = await deps.api.transcribe(blob);
    } catch {
      result = null; // The caption text is the fallback.
    }
    if (stale()) return;
    dispatch({ type: "TRANSCRIBED", attempt, result });
  }

  async function runSubmit(attempt: number): Promise<void> {
    const { question, answer, submitted } = state;
    const stale = () => disposed || state.attempt !== attempt || state.phase !== "submitting";
    try {
      if (!submitted) {
        const response = await deps.api.submit(sessionId!, { question, answer });
        if (stale()) return;
        completedAfterSubmit = Boolean(response.interview_completed);
        dispatch({ type: "ANSWER_SUBMITTED", attempt });
      }
      if (completedAfterSubmit) {
        dispatch({ type: "FINISHED", attempt });
        return;
      }
      const next = await deps.api.next(sessionId!, { question, user_answer: answer });
      if (stale()) return;
      if (next.interview_completed) {
        dispatch({ type: "FINISHED", attempt });
        return;
      }
      dispatch({
        type: "QUESTION_SHOWN",
        attempt,
        question: typeof next.question === "string" ? next.question : "",
        questionNumber: next.question_number,
        totalQuestions: next.total_questions || state.totalQuestions,
      });
    } catch (error) {
      if (stale()) return;
      dispatch({ type: "SUBMIT_FAILED", attempt, message: messageOf(error) });
    }
  }

  return {
    getState: () => snapshot,
    getSessionId: () => sessionId,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async start() {
      if (started || disposed) return;
      started = true;
      try {
        const response = await deps.api.start();
        if (disposed) return;
        sessionId = response.session_id;
        if (response.interview_completed) {
          dispatch({ type: "FINISHED", attempt: state.attempt });
          return;
        }
        dispatch({
          type: "QUESTION_SHOWN",
          attempt: state.attempt,
          question: response.question,
          questionNumber: response.question_number,
          totalQuestions: response.total_questions,
        });
      } catch (error) {
        if (!disposed) deps.onStartFailed(messageOf(error));
      }
    },

    finishAnswer() {
      void endAnswer(state.attempt);
    },
    startAnswer: () => dispatch({ type: "START_ANSWERING" }),
    answerAgain: () => dispatch({ type: "ANSWER_AGAIN" }),
    repeatQuestion: () => dispatch({ type: "REPEAT_QUESTION" }),
    typeInstead: () => dispatch({ type: "TYPE_INSTEAD" }),
    submitTyped: (text) => dispatch({ type: "TYPED_SUBMITTED", text }),
    retrySubmit: () => dispatch({ type: "RETRY_SUBMIT" }),

    cameraChanged(live) {
      if (live === lastCameraLive) return;
      lastCameraLive = live;
      dispatch({ type: live ? "CAMERA_BACK" : "CAMERA_LOST" });
    },

    async end(reason: EndReason = "ended_by_user") {
      if (ending) return;
      ending = true;
      const id = sessionId;
      dispose();
      if (!id) {
        deps.navigate("/home");
        return;
      }
      try {
        await deps.api.end(id, reason);
      } catch {
        // The report is opened either way (ROOM-6).
      }
      deps.navigate(`/report/${encodeURIComponent(id)}`);
    },

    dispose,
  };
}
