/**
 * Live captions through the browser's Web Speech API (CAP-1, CAP-4).
 *
 * The captions are a preview that appears while the student speaks. The saved answer comes from the
 * server's transcription; the caption text is only the fallback (CAP-3), so this module never throws
 * at its caller and reports trouble through `onUnavailable` instead.
 *
 * How the controller uses it:
 *  - `start()` begins a run and clears the earlier text. `stop()` ends the run but still takes the
 *    results the browser delivers shortly afterwards, until the recognition ends.
 *  - `text()` is the final text followed by the interim text, trimmed. Interim words are kept because a
 *    stopped recogniser often never turns its last words into final ones.
 *  - Browsers end a recognition by themselves after a pause, so the module starts a fresh one while a
 *    run is active and keeps the earlier text.
 *  - `onUnavailable` is called once per run when captions cannot work (permission, no service, no
 *    microphone, network, a refused start, or a restart loop). The round carries on without captions.
 */

interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: { readonly transcript: string } | undefined;
}

interface RecognitionEventLike {
  readonly results: ArrayLike<RecognitionResultLike>;
}

interface RecognitionErrorLike {
  readonly error: string;
}

/**
 * The part of SpeechRecognition this module uses. The handlers are only ever assigned, so their
 * event type is `never`: that keeps both the browser's class and test fakes assignable.
 */
export interface RecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: never) => void) | null;
  onerror: ((event: never) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionCtor = new () => RecognitionLike;

export interface LiveCaptionsOptions {
  onUpdate(finalText: string, interimText: string): void;
  onUnavailable(): void;
  /** The recognition class. `null` means unsupported; leave it out to use the browser's own. */
  Recognition?: RecognitionCtor | null;
  language?: string;
  /** Clock for the restart-loop guard. */
  now?: () => number;
}

export interface LiveCaptions {
  readonly supported: boolean;
  start(): void;
  stop(): void;
  text(): string;
}

/** Errors that mean captions cannot work in this browser or session. */
const FATAL_ERRORS = new Set(["not-allowed", "service-not-allowed", "audio-capture", "network"]);

/** Five endings in a row, each within a second of the start and with no words, count as a loop. */
const LOOP_LIMIT = 5;
const LOOP_WINDOW_MS = 1000;

function browserRecognition(): RecognitionCtor | null {
  const scope = globalThis as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

function defaultLanguage(): string {
  const language = typeof navigator !== "undefined" ? navigator.language : "";
  return /^en(-|_|$)/i.test(language) ? language : "en-US";
}

function joinText(first: string, second: string): string {
  return [first.trim(), second.trim()].filter(Boolean).join(" ");
}

export function createLiveCaptions(options: LiveCaptionsOptions): LiveCaptions {
  const Recognition = options.Recognition === undefined ? browserRecognition() : options.Recognition;
  const language = options.language ?? defaultLanguage();
  const now = options.now ?? (() => Date.now());

  let active = false;
  /** The recognition whose events count. Events from any other instance are ignored. */
  let current: RecognitionLike | null = null;
  let unavailableReported = false;
  /** Text from earlier recognitions of this run. */
  let committed = "";
  let sessionFinal = "";
  let sessionInterim = "";
  let gotResultSinceStart = false;
  let lastStartAt = 0;
  let quickEndings = 0;

  function emit(): void {
    options.onUpdate(joinText(committed, sessionFinal), sessionInterim.trim());
  }

  function fail(): void {
    active = false;
    if (unavailableReported) return;
    unavailableReported = true;
    options.onUnavailable();
  }

  function handleResult(event: RecognitionEventLike): void {
    let finalText = "";
    let interimText = "";
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result) continue;
      const transcript = result[0]?.transcript ?? "";
      if (result.isFinal) finalText = joinText(finalText, transcript);
      else interimText = joinText(interimText, transcript);
    }
    sessionFinal = finalText;
    sessionInterim = interimText;
    gotResultSinceStart = true;
    emit();
  }

  function handleError(code: string): void {
    if (FATAL_ERRORS.has(code)) fail();
    // "no-speech", "aborted" and anything unknown are not worth stopping for.
  }

  function handleEnd(): void {
    // Keep what this recognition heard, including words that never became final.
    committed = joinText(committed, joinText(sessionFinal, sessionInterim));
    sessionFinal = "";
    sessionInterim = "";
    if (!active) {
      current = null;
      return;
    }
    if (!gotResultSinceStart && now() - lastStartAt < LOOP_WINDOW_MS) quickEndings += 1;
    else quickEndings = 0;
    if (quickEndings >= LOOP_LIMIT) {
      current = null;
      fail();
      return;
    }
    begin();
  }

  function begin(): void {
    if (!Recognition) return;
    const recognition = new Recognition();
    current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.onresult = (event: RecognitionEventLike) => {
      if (current === recognition) handleResult(event);
    };
    recognition.onerror = (event: RecognitionErrorLike) => {
      if (current === recognition) handleError(event.error);
    };
    recognition.onend = () => {
      if (current === recognition) handleEnd();
    };
    sessionFinal = "";
    sessionInterim = "";
    gotResultSinceStart = false;
    lastStartAt = now();
    try {
      recognition.start();
    } catch (error) {
      // "Already started" is harmless; anything else means the browser will not give us captions.
      if ((error as { name?: string } | null)?.name === "InvalidStateError") return;
      current = null;
      fail();
    }
  }

  return {
    supported: Recognition !== null,

    start() {
      if (!Recognition || active) return;
      if (current) {
        // A recognition from the previous run is still winding down; make sure it is gone.
        const old = current;
        current = null;
        try {
          old.abort();
        } catch {
          // Nothing to do: it is already finished.
        }
      }
      active = true;
      unavailableReported = false;
      committed = "";
      sessionFinal = "";
      sessionInterim = "";
      quickEndings = 0;
      emit();
      begin();
    },

    stop() {
      if (!active) return;
      active = false;
      try {
        current?.stop();
      } catch {
        // Already stopped.
      }
    },

    text() {
      return joinText(joinText(committed, sessionFinal), sessionInterim);
    },
  };
}
