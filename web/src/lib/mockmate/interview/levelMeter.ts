/*
 * Microphone level meter: a thin Web Audio wrapper. It reads the stream through an
 * AnalyserNode on a setInterval (requestAnimationFrame pauses in background tabs, which
 * would freeze the level and the end-of-answer detector fed from it) and reports the RMS of
 * the time-domain samples, 0 for silence up to 1 for full scale.
 *
 * The analyser is not connected to the destination, so the student never hears themselves.
 * The caller owns the stream and the AudioContext (including resuming a suspended context):
 * stop() clears the interval and disconnects the nodes, and never stops the stream's tracks.
 * stop() may be called any number of times.
 */

export interface LevelMeter {
  stop(): void;
}

export function createLevelMeter(
  ctx: AudioContext,
  stream: MediaStream,
  onLevel: (rms: number) => void,
  intervalMs = 100,
): LevelMeter {
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const samples = new Float32Array(analyser.fftSize);
  let timer: ReturnType<typeof setInterval> | null = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) sum += samples[i]! * samples[i]!;
    onLevel(Math.sqrt(sum / samples.length));
  }, intervalMs);

  return {
    stop() {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
      source.disconnect();
      analyser.disconnect();
    },
  };
}
