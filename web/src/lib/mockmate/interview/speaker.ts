/**
 * The interviewer's voice (VOICE-1, VOICE-2).
 *
 * The audio comes from the server's text-to-speech endpoint and is played through the shared
 * AudioContext. The browser's own speech synthesis is never used: it is the robotic voice the rebuild
 * exists to remove.
 *
 * `speak` always settles with one of three outcomes and never rejects:
 *  - "ended"   the audio played to the end (blank text counts as ended, there is nothing to say),
 *  - "failed"  the voice could not be fetched, decoded or started, or preparing it took longer than
 *              `timeoutMs`, or the AudioContext is not running (for example the browser blocked
 *              autoplay). The room then shows the "Voice is unavailable" message,
 *  - "stopped" `stop()` was called, or a newer `speak` replaced this one.
 *
 * The timeout covers preparing the audio (request, read, decode), not playing it, so a long question
 * is never cut off. Only one speech is active at a time, and a stopped speech can never finish a newer
 * one: every speech has its own run, and callbacks from a finished run are ignored.
 */

export type SpeakOutcome = "ended" | "failed" | "stopped";

export interface SpeakerOptions {
  ctx: AudioContext;
  synthesize(text: string, signal: AbortSignal): Promise<Blob>;
  /** How long preparing the audio may take before the speech fails. Defaults to 45000. */
  timeoutMs?: number;
}

export interface Speaker {
  speak(text: string): Promise<SpeakOutcome>;
  stop(): void;
}

const DEFAULT_TIMEOUT_MS = 45000;

interface Run {
  finish(outcome: SpeakOutcome): void;
}

export function createSpeaker(options: SpeakerOptions): Speaker {
  const { ctx, synthesize } = options;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let current: Run | null = null;
  // Read through a function: `resume()` changes the state, which TypeScript cannot see.
  const isRunning = () => ctx.state === "running";

  return {
    speak(text: string): Promise<SpeakOutcome> {
      if (!text.trim()) return Promise.resolve("ended");
      current?.finish("stopped");

      return new Promise<SpeakOutcome>((resolve) => {
        const controller = new AbortController();
        let done = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let source: AudioBufferSourceNode | null = null;

        const run: Run = {
          finish(outcome) {
            if (done) return;
            done = true;
            if (timer !== null) clearTimeout(timer);
            timer = null;
            if (outcome !== "ended") controller.abort();
            if (source) {
              source.onended = null;
              if (outcome !== "ended") {
                try {
                  source.stop();
                } catch {
                  // It never started, or already ended.
                }
              }
              try {
                source.disconnect();
              } catch {
                // It was never connected.
              }
            }
            if (current === run) current = null;
            resolve(outcome);
          },
        };
        current = run;
        timer = setTimeout(() => run.finish("failed"), timeoutMs);

        void (async () => {
          try {
            const blob = await synthesize(text, controller.signal);
            if (done) return;
            const bytes = await blob.arrayBuffer();
            if (done) return;
            if (!isRunning()) {
              await ctx.resume();
              if (done) return;
              if (!isRunning()) {
                run.finish("failed");
                return;
              }
            }
            const audio = await ctx.decodeAudioData(bytes);
            if (done) return;
            const next = ctx.createBufferSource();
            source = next;
            next.buffer = audio;
            next.connect(ctx.destination);
            next.onended = () => run.finish("ended");
            if (timer !== null) clearTimeout(timer);
            timer = null;
            next.start(0);
          } catch {
            // A request that was aborted by stop() or by the timeout lands here too; the run is
            // already finished in that case and finish() does nothing.
            run.finish("failed");
          }
        })();
      });
    },

    stop() {
      current?.finish("stopped");
    },
  };
}
