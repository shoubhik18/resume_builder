/*
 * End-of-answer detector (pure and clock-free: no timers, no DOM, no audio).
 * The caller samples the microphone level (see levelMeter.ts) and calls
 * update(rms, nowMs) for every sample, with a monotonic clock in milliseconds. The detector
 * only decides; the controller turns each event into a turn-machine event
 * (speech-started -> SPEECH, silence-hint -> SILENCE_HINT, hint-cleared -> HINT_CLEARED,
 * no-speech-prompt -> NO_SPEECH_PROMPT, answer-ended / max-reached -> ANSWER_ENDED).
 *
 * Rules (TURN-3)
 *   Calibration  The first calibrationMs after the first update only measure the room.
 *                threshold = min(maxThreshold, max(minThreshold, mean(rms) * noiseMultiplier)).
 *                The maxThreshold clamp stops loud noise or early speech during calibration
 *                from setting a threshold that real speech can never reach.
 *   Speech       A run of samples above the threshold counts as speech once it spans minSpeechMs
 *                (first to last sample of the run). A run is ended by a quiet sample that comes at
 *                least minSpeechMs after its last loud sample, so short dips between words keep
 *                it alive but isolated noise bursts never add up. A burst shorter than that
 *                starts nothing and arms nothing.
 *   Silence      Measured from the last sample above the threshold, once speech has started.
 *                hintSilenceMs -> silence-hint; endSilenceMs -> answer-ended.
 *   No speech    noSpeechPromptMs after the first update, with no speech: no-speech-prompt
 *                (once). It never ends the answer.
 *   Maximum      maxAnswerMs after the first update: max-reached (once).
 *
 * update() returns at most one event, or null. When one call could produce several, the
 * highest in this order wins and the others are dropped (the answer is over, or the state they
 * describe has changed):
 *   1. max-reached         (ends the answer whatever else is true)
 *   2. answer-ended
 *   3. speech-started      (so no-speech-prompt is never sent once speech has started)
 *   4. no-speech-prompt
 *   5. silence-hint
 *   6. hint-cleared
 * Hence a single late update that crosses both the 2 s and 4 s limits yields answer-ended only.
 *
 * Once-only events: speech-started, no-speech-prompt, answer-ended and max-reached each fire at
 * most once until reset(). After answer-ended or max-reached the detector is finished and
 * returns null for every update. silence-hint and hint-cleared repeat for every pause, because
 * each speech resumption restarts the silence clock.
 *
 * reset() returns the detector to its initial state: calibration, the clock origin and every
 * once-only flag start again at the next update.
 */

export type SilenceEvent =
  | "speech-started"
  | "silence-hint"
  | "hint-cleared"
  | "answer-ended"
  | "no-speech-prompt"
  | "max-reached";

export interface SilenceOptions {
  calibrationMs: number;
  minThreshold: number;
  noiseMultiplier: number;
  minSpeechMs: number;
  hintSilenceMs: number;
  endSilenceMs: number;
  noSpeechPromptMs: number;
  maxAnswerMs: number;
  maxThreshold: number;
}

export const SILENCE_DEFAULTS: SilenceOptions = {
  calibrationMs: 600,
  minThreshold: 0.015,
  noiseMultiplier: 2.5,
  minSpeechMs: 400,
  hintSilenceMs: 2000,
  endSilenceMs: 4000,
  noSpeechPromptMs: 20000,
  maxAnswerMs: 180000,
  maxThreshold: 0.06,
};

export interface SilenceDetector {
  update(rms: number, nowMs: number): SilenceEvent | null;
  reset(): void;
}

export function createSilenceDetector(opts: Partial<SilenceOptions> = {}): SilenceDetector {
  const o: SilenceOptions = { ...SILENCE_DEFAULTS, ...opts };

  let originMs: number | null = null;
  let calibrationSum = 0;
  let calibrationCount = 0;
  let threshold: number | null = null;
  let runStartMs: number | null = null;
  let lastAboveMs = 0;
  let speechStarted = false;
  let hintShown = false;
  let promptSent = false;
  let finished = false;

  function reset(): void {
    originMs = null;
    calibrationSum = 0;
    calibrationCount = 0;
    threshold = null;
    runStartMs = null;
    lastAboveMs = 0;
    speechStarted = false;
    hintShown = false;
    promptSent = false;
    finished = false;
  }

  function update(rms: number, nowMs: number): SilenceEvent | null {
    if (finished) return null;
    // A time that is not a number would poison every comparison below, and as the first sample it
    // would become the origin for good.
    if (!Number.isFinite(nowMs)) return null;
    const level = Number.isFinite(rms) && rms > 0 ? rms : 0;
    if (originMs === null) originMs = nowMs;
    const elapsed = nowMs - originMs;

    if (elapsed >= o.maxAnswerMs) {
      finished = true;
      return "max-reached";
    }

    if (threshold === null) {
      if (elapsed < o.calibrationMs) {
        calibrationSum += level;
        calibrationCount += 1;
        return null;
      }
      const mean = calibrationCount > 0 ? calibrationSum / calibrationCount : 0;
      threshold = Math.min(o.maxThreshold, Math.max(o.minThreshold, mean * o.noiseMultiplier));
    }

    const above = level > threshold;
    let started = false;
    let cleared = false;

    if (!speechStarted) {
      if (!above) {
        // A quiet sample at least minSpeechMs after the run's last loud one ends that run.
        if (runStartMs !== null && nowMs - lastAboveMs >= o.minSpeechMs) runStartMs = null;
      } else {
        if (runStartMs === null) runStartMs = nowMs;
        lastAboveMs = nowMs;
        if (nowMs - runStartMs >= o.minSpeechMs) {
          speechStarted = true;
          started = true;
        }
      }
    } else if (above) {
      lastAboveMs = nowMs;
      if (hintShown) {
        hintShown = false;
        cleared = true;
      }
    }

    if (speechStarted && !above) {
      const silence = nowMs - lastAboveMs;
      if (silence >= o.endSilenceMs) {
        finished = true;
        return "answer-ended";
      }
      if (silence >= o.hintSilenceMs && !hintShown) {
        hintShown = true;
        return "silence-hint";
      }
    }

    if (started) return "speech-started";
    if (!speechStarted && !promptSent && elapsed >= o.noSpeechPromptMs) {
      promptSent = true;
      return "no-speech-prompt";
    }
    if (cleared) return "hint-cleared";
    return null;
  }

  return { update, reset };
}
