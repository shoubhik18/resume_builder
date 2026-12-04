/*
 * Spoken-turn state machine (pure: no timers, no network, no DOM).
 * A controller owns the side effects and dispatches events; this reducer only decides state.
 *
 * Phases (TurnPhase)
 *   starting       waiting for the start response (initial)
 *   speaking       the interviewer is speaking the question
 *   awaitingStart  voice failed or the camera came back; student presses Start answering
 *   listening      recording the answer, live captions and hints
 *   transcribing   answer ended; waiting for speech-to-text
 *   submitting     answer chosen; submit then next-question are in flight
 *   retry          no answer text ("We didn't catch that."): Answer again / Type instead
 *   typing         text box open
 *   submitFailed   submit or next-question failed; answer kept for Retry
 *   cameraPaused   the camera stopped; the round is paused
 *   finished       the round is complete; open the report
 *
 * Events (TurnEvent) and the transitions they cause
 *   QUESTION_SHOWN {attempt,question,questionNumber,totalQuestions}  starting|submitting -> speaking
 *                  (cameraPaused if the camera is off); resets the answer; attempt+1
 *   FINISHED {attempt}                  starting|submitting -> finished
 *   SPEECH_ENDED {attempt}              speaking -> listening; attempt+1
 *   SPEECH_FAILED {attempt}             speaking -> awaitingStart, voiceUnavailable
 *   START_ANSWERING                     awaitingStart -> listening; attempt+1
 *   CAPTION {attempt,finalText,interimText}  listening: replaces the live caption
 *   SILENCE_HINT / NO_SPEECH_PROMPT {attempt}  listening: hint "silence" / "noSpeech"
 *   HINT_CLEARED {attempt}              listening: hint null
 *   ANSWER_ENDED {attempt}              listening -> transcribing (keeps the caption); sent by the
 *                                       4 s silence, 3 minute and "I'm done" paths alike
 *   TRANSCRIBED {attempt,result}        transcribing -> submitting, or retry when the chosen
 *                                       answer is empty; result null means transcription failed
 *   ANSWER_AGAIN                        retry -> listening; attempt+1
 *   TYPE_INSTEAD                        awaitingStart|listening|transcribing|retry -> typing; attempt+1
 *   TYPED_SUBMITTED {text}              typing -> submitting (blank text is ignored)
 *   REPEAT_QUESTION                     awaitingStart|listening|transcribing|retry|typing -> speaking;
 *                                       attempt+1
 *   ANSWER_SUBMITTED {attempt}          submitting: sets submitted so Retry skips the submit call
 *   SUBMIT_FAILED {attempt,message}     submitting -> submitFailed, answer kept
 *   RETRY_SUBMIT                        submitFailed -> submitting
 *   CAMERA_LOST                         speaking|awaitingStart|listening|transcribing|retry|typing
 *                                       -> cameraPaused, transcript and answer cleared; attempt+1.
 *                                       Elsewhere only cameraOff is recorded.
 *   CAMERA_BACK                         cameraPaused -> awaitingStart; clears cameraOff
 *
 * attempt: `state.attempt` increments whenever an answer restarts or is discarded. The events
 * that bump it are QUESTION_SHOWN, SPEECH_ENDED, START_ANSWERING, ANSWER_AGAIN, TYPE_INSTEAD,
 * REPEAT_QUESTION and CAMERA_LOST.
 * Events that carry a required `attempt` are ignored (the same state object is returned)
 * when it is not the current `state.attempt`, so a late event from a discarded attempt is
 * dropped. These are exactly the events that originate from async work, timers or detectors:
 *   QUESTION_SHOWN, FINISHED, SPEECH_ENDED, SPEECH_FAILED, CAPTION, SILENCE_HINT,
 *   NO_SPEECH_PROMPT, HINT_CLEARED, ANSWER_ENDED, TRANSCRIBED, ANSWER_SUBMITTED, SUBMIT_FAILED.
 * The controller must read `state.attempt` when it starts that work (speech playback,
 * recogniser, silence detector and its timers, transcription, submit) and put that value on
 * every event the work later dispatches. The "I'm done" button reads `state.attempt` when
 * clicked.
 * The events that carry no attempt are only genuine user or camera actions, dispatched at the
 * moment they happen, so they are current by definition: START_ANSWERING, ANSWER_AGAIN,
 * TYPE_INSTEAD, TYPED_SUBMITTED, REPEAT_QUESTION, RETRY_SUBMIT (button presses), and
 * CAMERA_LOST, CAMERA_BACK (the camera's current state).
 * Any event that does not apply in the current phase also returns the same state object.
 *
 * Caption flush: CAPTION is only accepted in `listening`, and the CAP-3 fallback is built
 * from the caption frozen when ANSWER_ENDED moves to `transcribing`. The controller must
 * dispatch the last final caption text (CAPTION) before it dispatches ANSWER_ENDED.
 */

export type TurnPhase =
  | "starting"
  | "speaking"
  | "awaitingStart"
  | "listening"
  | "transcribing"
  | "submitting"
  | "retry"
  | "typing"
  | "submitFailed"
  | "cameraPaused"
  | "finished";

export type TurnHint = "silence" | "noSpeech" | null;

export interface TurnState {
  phase: TurnPhase;
  question: string;
  questionNumber: number;
  totalQuestions: number;
  /** Voice failed for this question (VOICE-2). */
  voiceUnavailable: boolean;
  /** Live caption: finished words and not-yet-final words (CAP-1). */
  finalText: string;
  interimText: string;
  /** "silence" is the 2 second message, "noSpeech" the 20 second prompt (TURN-3). */
  hint: TurnHint;
  /** The text chosen for submission. Empty until transcription or typing finishes. */
  answer: string;
  /** Message of the last submit failure, kept with the answer for Retry (TURN-9). */
  submitError: string | null;
  /** The submit call already succeeded and only the next-question call is left. */
  submitted: boolean;
  /** The camera is currently off, even when the phase cannot pause. */
  cameraOff: boolean;
  /** Increments when an answer restarts or is discarded. */
  attempt: number;
}

export type TurnEvent =
  | { type: "QUESTION_SHOWN"; attempt: number; question: string; questionNumber: number; totalQuestions: number }
  | { type: "FINISHED"; attempt: number }
  | { type: "SPEECH_ENDED"; attempt: number }
  | { type: "SPEECH_FAILED"; attempt: number }
  | { type: "START_ANSWERING" }
  | { type: "CAPTION"; attempt: number; finalText: string; interimText: string }
  | { type: "SILENCE_HINT"; attempt: number }
  | { type: "NO_SPEECH_PROMPT"; attempt: number }
  | { type: "HINT_CLEARED"; attempt: number }
  | { type: "ANSWER_ENDED"; attempt: number }
  | { type: "TRANSCRIBED"; attempt: number; result: TranscriptionResult | null }
  | { type: "ANSWER_AGAIN" }
  | { type: "TYPE_INSTEAD" }
  | { type: "TYPED_SUBMITTED"; text: string }
  | { type: "REPEAT_QUESTION" }
  | { type: "ANSWER_SUBMITTED"; attempt: number }
  | { type: "SUBMIT_FAILED"; attempt: number; message: string }
  | { type: "RETRY_SUBMIT" }
  | { type: "CAMERA_LOST" }
  | { type: "CAMERA_BACK" };

export interface TranscriptionResult {
  text?: string;
  is_silent?: boolean;
}

export const initialTurnState: TurnState = {
  phase: "starting",
  question: "",
  questionNumber: 0,
  totalQuestions: 0,
  voiceUnavailable: false,
  finalText: "",
  interimText: "",
  hint: null,
  answer: "",
  submitError: null,
  submitted: false,
  cameraOff: false,
  attempt: 0,
};

const NO_ANSWER_TEXT = "no answer";
const ACKNOWLEDGEMENTS = ["Thanks.", "Got it.", "Okay, thank you."] as const;

/** TURN-7, CAP-2, CAP-3: transcription text wins; otherwise the caption; otherwise empty. */
export function chooseAnswerText(
  result: TranscriptionResult | null,
  captionText: string,
): string {
  const text = result?.text?.trim() ?? "";
  const usable = !!text && !result?.is_silent && text.toLowerCase() !== NO_ANSWER_TEXT;
  return usable ? text : captionText.trim();
}

/** VOICE-5: question 1 is spoken unchanged, later ones get a rotating acknowledgement. */
export function spokenQuestion(question: string, questionNumber: number): string {
  if (!Number.isInteger(questionNumber) || questionNumber < 2) return question;
  return `${ACKNOWLEDGEMENTS[(questionNumber - 2) % ACKNOWLEDGEMENTS.length]} ${question}`;
}

const PAUSABLE: readonly TurnPhase[] = [
  "speaking",
  "awaitingStart",
  "listening",
  "transcribing",
  "retry",
  "typing",
];

function inPhase(state: TurnState, ...phases: TurnPhase[]): boolean {
  return phases.includes(state.phase);
}

/** An answer attempt starts or is discarded: clear the transcript and bump the attempt. */
function freshAttempt(state: TurnState, patch: Partial<TurnState>): TurnState {
  return {
    ...state,
    finalText: "",
    interimText: "",
    hint: null,
    answer: "",
    submitError: null,
    submitted: false,
    attempt: state.attempt + 1,
    ...patch,
  };
}

function captionText(state: TurnState): string {
  return [state.finalText.trim(), state.interimText.trim()].filter(Boolean).join(" ");
}

export function turnReducer(state: TurnState, event: TurnEvent): TurnState {
  switch (event.type) {
    case "QUESTION_SHOWN":
      if (!inPhase(state, "starting", "submitting") || event.attempt !== state.attempt) return state;
      return freshAttempt(state, {
        phase: state.cameraOff ? "cameraPaused" : "speaking",
        question: event.question,
        questionNumber: event.questionNumber,
        totalQuestions: event.totalQuestions,
        voiceUnavailable: false,
      });

    case "FINISHED":
      if (!inPhase(state, "starting", "submitting") || event.attempt !== state.attempt) return state;
      return { ...state, phase: "finished", hint: null };

    case "SPEECH_ENDED":
      if (!inPhase(state, "speaking") || event.attempt !== state.attempt) return state;
      return freshAttempt(state, { phase: "listening" });

    case "SPEECH_FAILED":
      if (!inPhase(state, "speaking") || event.attempt !== state.attempt) return state;
      return { ...state, phase: "awaitingStart", voiceUnavailable: true };

    case "START_ANSWERING":
      if (!inPhase(state, "awaitingStart")) return state;
      return freshAttempt(state, { phase: "listening" });

    case "CAPTION":
      if (!inPhase(state, "listening") || event.attempt !== state.attempt) return state;
      return { ...state, finalText: event.finalText, interimText: event.interimText };

    case "SILENCE_HINT":
      if (!inPhase(state, "listening") || event.attempt !== state.attempt) return state;
      return { ...state, hint: "silence" };

    case "NO_SPEECH_PROMPT":
      if (!inPhase(state, "listening") || event.attempt !== state.attempt) return state;
      return { ...state, hint: "noSpeech" };

    case "HINT_CLEARED":
      if (!inPhase(state, "listening") || event.attempt !== state.attempt) return state;
      return { ...state, hint: null };

    case "ANSWER_ENDED":
      if (!inPhase(state, "listening") || event.attempt !== state.attempt) return state;
      return { ...state, phase: "transcribing", hint: null };

    case "TRANSCRIBED": {
      if (!inPhase(state, "transcribing") || event.attempt !== state.attempt) return state;
      const answer = chooseAnswerText(event.result, captionText(state));
      return { ...state, phase: answer ? "submitting" : "retry", answer };
    }

    case "ANSWER_AGAIN":
      if (!inPhase(state, "retry")) return state;
      return freshAttempt(state, { phase: "listening" });

    case "TYPE_INSTEAD":
      if (!inPhase(state, "awaitingStart", "listening", "transcribing", "retry")) return state;
      return freshAttempt(state, { phase: "typing" });

    case "TYPED_SUBMITTED": {
      if (!inPhase(state, "typing")) return state;
      const answer = event.text.trim();
      if (!answer) return state;
      return { ...state, phase: "submitting", answer };
    }

    case "REPEAT_QUESTION":
      if (!inPhase(state, "awaitingStart", "listening", "transcribing", "retry", "typing")) {
        return state;
      }
      return freshAttempt(state, { phase: "speaking", voiceUnavailable: false });

    case "ANSWER_SUBMITTED":
      if (!inPhase(state, "submitting") || event.attempt !== state.attempt) return state;
      return { ...state, submitted: true };

    case "SUBMIT_FAILED":
      if (!inPhase(state, "submitting") || event.attempt !== state.attempt) return state;
      return { ...state, phase: "submitFailed", submitError: event.message };

    case "RETRY_SUBMIT":
      if (!inPhase(state, "submitFailed")) return state;
      return { ...state, phase: "submitting", submitError: null };

    case "CAMERA_LOST":
      if (state.phase === "finished") return state;
      if (PAUSABLE.includes(state.phase)) {
        return freshAttempt(state, { phase: "cameraPaused", cameraOff: true });
      }
      return state.cameraOff ? state : { ...state, cameraOff: true };

    case "CAMERA_BACK":
      if (state.phase === "finished") return state;
      if (!state.cameraOff && state.phase !== "cameraPaused") return state;
      return {
        ...state,
        cameraOff: false,
        phase: state.phase === "cameraPaused" ? "awaitingStart" : state.phase,
      };
  }
}
