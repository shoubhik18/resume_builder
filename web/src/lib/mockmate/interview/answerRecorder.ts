/*
 * Answer recorder: a thin MediaRecorder wrapper that produces the audio blob `transcribe`
 * uploads.
 *
 * Only the stream's audio tracks are recorded (a new MediaStream is built from them), so the
 * camera video is never captured. audio/webm;codecs=opus is requested when the browser says it
 * supports it; otherwise the browser picks its own format. Neither stop() nor cancel() stops
 * any track of the stream passed in: the stream belongs to the caller.
 *
 *   stop()    Resolves once, with every chunk as one Blob typed with the recorder's mime type
 *             (an empty recording resolves an empty Blob). Rejects if the recorder reported an
 *             error, including one that happened before stop() was called. Calling it again
 *             returns the same promise.
 *   cancel()  Stops the recorder and discards everything recorded, detaching its handlers so
 *             late chunks are dropped. A later stop(), or one still waiting, resolves an empty
 *             Blob. After a stop() that has already settled, cancel() does nothing. Safe to
 *             call repeatedly.
 */

const PREFERRED_MIME_TYPE = "audio/webm;codecs=opus";

export interface AnswerRecording {
  stop(): Promise<Blob>;
  cancel(): void;
}

export function startAnswerRecording(stream: MediaStream): AnswerRecording {
  const audioOnly = new MediaStream(stream.getAudioTracks());
  const preferred =
    typeof MediaRecorder.isTypeSupported === "function" &&
    MediaRecorder.isTypeSupported(PREFERRED_MIME_TYPE);
  const recorder = preferred
    ? new MediaRecorder(audioOnly, { mimeType: PREFERRED_MIME_TYPE })
    : new MediaRecorder(audioOnly);
  const mimeType = recorder.mimeType || (preferred ? PREFERRED_MIME_TYPE : "");

  const chunks: Blob[] = [];
  let failure: Error | null = null;
  let stopPromise: Promise<Blob> | null = null;
  let settled = false;
  let resolveStop: ((blob: Blob) => void) | null = null;
  let rejectStop: ((error: Error) => void) | null = null;

  const emptyBlob = () => new Blob([], { type: mimeType });

  function settle(blob: Blob): void {
    settled = true;
    resolveStop?.(blob);
  }

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onerror = (event) => {
    failure = (event as { error?: Error }).error ?? new Error("Recording failed");
    if (rejectStop) {
      settled = true;
      rejectStop(failure);
    }
  };
  recorder.onstop = () => {
    if (resolveStop && !settled) settle(new Blob(chunks, { type: mimeType }));
  };

  recorder.start();

  return {
    stop() {
      if (stopPromise) return stopPromise;
      stopPromise = new Promise<Blob>((resolve, reject) => {
        resolveStop = resolve;
        rejectStop = reject;
        if (failure) {
          settled = true;
          reject(failure);
        } else if (recorder.state === "inactive") {
          // The recorder already ended on its own: everything it recorded has been delivered.
          settle(new Blob(chunks, { type: mimeType }));
        } else {
          recorder.stop();
        }
      });
      return stopPromise;
    },

    cancel() {
      if (settled) return;
      const waiting = stopPromise !== null;
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") recorder.stop();
      if (waiting) {
        settle(emptyBlob());
      } else {
        settled = true;
        stopPromise = Promise.resolve(emptyBlob());
      }
    },
  };
}
