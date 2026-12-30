/**
 * Lightweight, zero-dependency Web Audio API sound effects.
 * 100% original procedural synthesis — safe for open-source & portfolio use,
 * zero external audio assets, zero extra bandwidth.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (Ctor === undefined) return null;
  if (audioCtx === null) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // ignore autoplay restriction errors
    });
  }
  return audioCtx;
}

interface ToneSpec {
  readonly freq: number;
  readonly delay: number;
  readonly duration: number;
  readonly gain: number;
  readonly type: OscillatorType;
}

function playSequence(notes: readonly ToneSpec[]): void {
  try {
    const ctx = getAudioContext();
    if (ctx === null) return;
    const base = ctx.currentTime;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, base + note.delay);

      env.gain.setValueAtTime(0.0001, base + note.delay);
      env.gain.exponentialRampToValueAtTime(note.gain, base + note.delay + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, base + note.delay + note.duration);

      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(base + note.delay);
      osc.stop(base + note.delay + note.duration + 0.03);
    }
  } catch {
    // Never break gameplay if audio is unavailable or blocked.
  }
}

/**
 * Unlock/resume AudioContext inside a user gesture (required by iOS Safari).
 */
export function unlockAudio(): void {
  try {
    void getAudioContext();
  } catch {
    // ignore
  }
}

/**
 * Warm ascending major-triad chime played when the player solves the word.
 */
export function playWinSound(): void {
  playSequence([
    { freq: 523.25, delay: 0.0, duration: 0.22, gain: 0.11, type: 'triangle' }, // C5
    { freq: 659.25, delay: 0.09, duration: 0.24, gain: 0.11, type: 'triangle' }, // E5
    { freq: 783.99, delay: 0.18, duration: 0.28, gain: 0.12, type: 'triangle' }, // G5
    { freq: 1046.5, delay: 0.27, duration: 0.45, gain: 0.1, type: 'sine' }, // C6
  ]);
}

/**
 * Soft descending minor cadence played when the player exhausts all 6 guesses.
 */
export function playLoseSound(): void {
  playSequence([
    { freq: 329.63, delay: 0.0, duration: 0.24, gain: 0.09, type: 'sine' }, // E4
    { freq: 293.66, delay: 0.15, duration: 0.26, gain: 0.09, type: 'sine' }, // D4
    { freq: 220.0, delay: 0.3, duration: 0.48, gain: 0.1, type: 'triangle' }, // A3
  ]);
}
