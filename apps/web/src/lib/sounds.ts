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
 * Short filtered noise pop simulating a party-popper burst.
 */
function playPopBurst(ctx: AudioContext, startAt: number, gainPeak: number): void {
  const sampleCount = Math.floor(ctx.sampleRate * 0.14);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount;
    data[i] = (Math.random() * 2 - 1) * (1 - t) * (1 - t);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, startAt);
  filter.frequency.exponentialRampToValueAtTime(320, startAt + 0.12);
  filter.Q.value = 1.2;

  const env = ctx.createGain();
  env.gain.setValueAtTime(gainPeak, startAt);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.13);

  src.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);
  src.start(startAt);
  src.stop(startAt + 0.15);

  // Punchy low thump behind the pop
  const thump = ctx.createOscillator();
  const thumpEnv = ctx.createGain();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(210, startAt);
  thump.frequency.exponentialRampToValueAtTime(58, startAt + 0.11);
  thumpEnv.gain.setValueAtTime(gainPeak * 0.85, startAt);
  thumpEnv.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.12);
  thump.connect(thumpEnv);
  thumpEnv.connect(ctx.destination);
  thump.start(startAt);
  thump.stop(startAt + 0.13);
}

/**
 * Extended (~3.4s) party-popper celebration fanfare played on solving the word:
 * dual popper bursts, triumphant rising arpeggios, sustained major chord swell,
 * and a shimmering confetti chime tail.
 */
export function playWinSound(): void {
  try {
    const ctx = getAudioContext();
    if (ctx === null) return;
    const base = ctx.currentTime;

    // Dual party-popper explosions (left then right!)
    playPopBurst(ctx, base, 0.22);
    playPopBurst(ctx, base + 0.34, 0.16);
    playPopBurst(ctx, base + 0.82, 0.14);

    // Rising triumphant fanfare + call-and-response + sustained victory chord + sparkle tail
    playSequence([
      // Phrase 1: C major burst
      { freq: 523.25, delay: 0.03, duration: 0.18, gain: 0.11, type: 'triangle' }, // C5
      { freq: 659.25, delay: 0.12, duration: 0.18, gain: 0.11, type: 'triangle' }, // E5
      { freq: 783.99, delay: 0.21, duration: 0.2, gain: 0.12, type: 'triangle' }, // G5
      { freq: 1046.5, delay: 0.31, duration: 0.38, gain: 0.13, type: 'triangle' }, // C6

      // Phrase 2: uplifting lift
      { freq: 783.99, delay: 0.56, duration: 0.15, gain: 0.1, type: 'triangle' }, // G5
      { freq: 987.77, delay: 0.67, duration: 0.15, gain: 0.1, type: 'triangle' }, // B5
      { freq: 1174.66, delay: 0.78, duration: 0.18, gain: 0.11, type: 'triangle' }, // D6
      { freq: 1567.98, delay: 0.9, duration: 0.42, gain: 0.1, type: 'sine' }, // G6

      // Phrase 3: victory chord stab & warm swell (~1.8s sustain!)
      { freq: 261.63, delay: 1.15, duration: 1.75, gain: 0.085, type: 'triangle' }, // C4 bass
      { freq: 392.0, delay: 1.15, duration: 1.7, gain: 0.075, type: 'triangle' }, // G4
      { freq: 523.25, delay: 1.15, duration: 1.68, gain: 0.085, type: 'triangle' }, // C5
      { freq: 659.25, delay: 1.15, duration: 1.65, gain: 0.08, type: 'sine' }, // E5
      { freq: 783.99, delay: 1.18, duration: 1.65, gain: 0.07, type: 'sine' }, // G5
      { freq: 1046.5, delay: 1.2, duration: 1.75, gain: 0.09, type: 'triangle' }, // C6

      // Sparkle tail while confetti flutters down
      { freq: 1318.51, delay: 1.48, duration: 0.55, gain: 0.05, type: 'sine' }, // E6
      { freq: 1567.98, delay: 1.68, duration: 0.6, gain: 0.05, type: 'sine' }, // G6
      { freq: 2093.0, delay: 1.9, duration: 0.75, gain: 0.045, type: 'sine' }, // C7
      { freq: 1567.98, delay: 2.18, duration: 0.7, gain: 0.04, type: 'sine' }, // G6
      { freq: 1975.53, delay: 2.42, duration: 0.7, gain: 0.035, type: 'sine' }, // B6
      { freq: 2093.0, delay: 2.66, duration: 0.85, gain: 0.045, type: 'sine' }, // C7
    ]);
  } catch {
    // Never break gameplay if audio is unavailable or blocked.
  }
}

/**
 * Soft descending minor cadence with subtle low thump when all 6 guesses are exhausted.
 */
export function playLoseSound(): void {
  try {
    const ctx = getAudioContext();
    if (ctx === null) return;
    const base = ctx.currentTime;

    playSequence([
      { freq: 392.0, delay: 0.0, duration: 0.24, gain: 0.085, type: 'triangle' }, // G4
      { freq: 349.23, delay: 0.16, duration: 0.24, gain: 0.085, type: 'triangle' }, // F4
      { freq: 311.13, delay: 0.34, duration: 0.28, gain: 0.09, type: 'sine' }, // Eb4
      { freq: 261.63, delay: 0.56, duration: 0.65, gain: 0.11, type: 'triangle' }, // C4
      { freq: 130.81, delay: 0.56, duration: 0.72, gain: 0.09, type: 'sine' }, // C3 bass
    ]);

    const thump = ctx.createOscillator();
    const env = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140, base + 0.56);
    thump.frequency.exponentialRampToValueAtTime(48, base + 0.92);
    env.gain.setValueAtTime(0.11, base + 0.56);
    env.gain.exponentialRampToValueAtTime(0.0001, base + 0.95);
    thump.connect(env);
    env.connect(ctx.destination);
    thump.start(base + 0.56);
    thump.stop(base + 0.98);
  } catch {
    // Never break gameplay if audio is unavailable.
  }
}

/**
 * Distinct clock-bell expiry sound played when round time or sudden death runs out.
 */
export function playTimeUpSound(): void {
  playSequence([
    { freq: 659.25, delay: 0.0, duration: 0.18, gain: 0.09, type: 'triangle' }, // E5
    { freq: 659.25, delay: 0.22, duration: 0.22, gain: 0.09, type: 'triangle' }, // E5
    { freq: 523.25, delay: 0.46, duration: 0.32, gain: 0.09, type: 'sine' }, // C5
    { freq: 392.0, delay: 0.68, duration: 0.65, gain: 0.1, type: 'triangle' }, // G4
    { freq: 196.0, delay: 0.68, duration: 0.75, gain: 0.08, type: 'sine' }, // G3
  ]);
}

/**
 * Short warm glass-chime played when revealing a hint bulb.
 */
export function playHintSound(): void {
  playSequence([
    { freq: 587.33, delay: 0.0, duration: 0.22, gain: 0.075, type: 'sine' }, // D5
    { freq: 880.0, delay: 0.07, duration: 0.32, gain: 0.065, type: 'triangle' }, // A5
  ]);
}
