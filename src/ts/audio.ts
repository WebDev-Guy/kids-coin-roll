/** Sound effects (Web Audio) and read-aloud (speech synthesis). Both fail silently. */
let enabled = true;
let ctx: AudioContext | null = null;

/** Turns all sound on or off; turning it off also stops speech mid-sentence. */
export const setSound = (on: boolean) => {
  enabled = on;
  if (!on) {
    try {
      speechSynthesis.cancel();
    } catch {
      /* not supported */
    }
  }
};
export const soundOn = () => enabled;

/** Plays one note: `freq` in Hz, `dur` and `delay` in seconds, `vol` from 0 to 1. */
function tone(freq: number, dur = 0.12, type: OscillatorType = 'sine', vol = 0.14, delay = 0) {
  if (!enabled) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  } catch {
    /* audio blocked or not supported */
  }
}

export const sfx = {
  rattle: () => {
    for (let i = 0; i < 9; i++) tone(160 + Math.random() * 260, 0.05, 'square', 0.04, i * 0.1);
  },
  good: () => [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.15, i * 0.09)),
  bad: () => {
    tone(260, 0.16, 'sawtooth', 0.06);
    tone(190, 0.28, 'sawtooth', 0.06, 0.14);
  },
  clink: () => {
    tone(1900, 0.09, 'sine', 0.12);
    tone(2600, 0.14, 'sine', 0.08, 0.06);
  },
  /** Rising notes while counting. */
  tap: (step: number) => tone(440 * Math.pow(2, Math.min(step, 14) / 12), 0.1, 'triangle', 0.13),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, i * 0.12)),
};

/** Text spoken aloud reads "25¢" as "25 cents". */
export const spokenText = (text: string) =>
  text.replace(/(\d+)¢/g, (_, n: string) => (n === '1' ? '1 cent' : `${n} cents`)).replace(/¢/g, ' cents');

/** Reads `text` aloud, replacing anything still being spoken. */
export function speak(text: string) {
  if (!enabled || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spokenText(text));
    u.rate = 0.92;
    u.pitch = 1.2;
    speechSynthesis.speak(u);
  } catch {
    /* not supported */
  }
}
