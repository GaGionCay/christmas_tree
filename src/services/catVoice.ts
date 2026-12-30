/** The cat's voice: her recordings, and voices made with Web Audio to stand in for them. */
import { audioEngine } from './audioEngine';
import { loopClip, playClip, PURR_LOOP, voicesAllowed, watchVoices, type Loop } from './petVoice';

/** One "meo": a buzzy tone that rises and falls through a moving mouth-shaped filter. */
function meow(ctx: AudioContext, out: AudioNode, at: number) {
  const osc = ctx.createOscillator(), mouth = ctx.createBiquadFilter(), gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(520, at);
  osc.frequency.exponentialRampToValueAtTime(820, at + 0.12);
  osc.frequency.exponentialRampToValueAtTime(480, at + 0.38);
  mouth.type = 'bandpass';
  mouth.Q.value = 4;
  mouth.frequency.setValueAtTime(900, at);
  mouth.frequency.linearRampToValueAtTime(1900, at + 0.14);
  mouth.frequency.linearRampToValueAtTime(1000, at + 0.38);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.5, at + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
  osc.connect(mouth).connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + 0.42);
}

/** One "gru": a low hum chopped about 26 times a second. */
function purr(ctx: AudioContext, out: AudioNode, at: number) {
  const osc = ctx.createOscillator(), chop = ctx.createOscillator(), depth = ctx.createGain(), shake = ctx.createGain(), gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(95, at);
  osc.frequency.linearRampToValueAtTime(130, at + 0.45);
  chop.frequency.value = 26;
  depth.gain.value = 0.5;
  shake.gain.value = 0.5;
  chop.connect(depth).connect(shake.gain);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.9, at + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  osc.connect(shake).connect(gain).connect(out);
  for (const o of [osc, chop]) { o.start(at); o.stop(at + 0.52); }
}

/** How long a tap keeps her purring. */
export const PET_PURR_SECONDS = 3.5;

// one purr at most, however many reasons there are for it
let held = false, until = 0, purring: Loop | null = null, timer: ReturnType<typeof setTimeout> | undefined;
/** While she is stroked, how loud she has got, 0 to 1; else null. */
let hand: number | null = null, slowly = false;
/** After a hand is gone the purr takes its time to die away. */
export const STROKE_FADE = 1.8;

function refresh() {
  clearTimeout(timer);
  const left = until - Date.now();
  const wanted = (held || hand !== null || left > 0) && voicesAllowed();
  if (wanted && !purring) purring = loopClip('purr', PURR_LOOP, purr, 0.6);
  else if (!wanted && purring) {
    if (slowly && voicesAllowed()) {
      // it stays the one purr while it dies away, so that a hand coming back takes it up again
      slowly = false;
      purring.volume(0, STROKE_FADE);
      timer = setTimeout(refresh, STROKE_FADE * 1000);
      return;
    }
    purring.stop();
    purring = null;
  }
  slowly = false;
  // soft as the hand starts, and louder than usual once she is well warmed to it
  purring?.volume(audioEngine.getSnapshot().volume * (hand === null ? 1 : 0.35 + 0.95 * hand));
  if (purring && !held && hand === null) timer = setTimeout(refresh, left);
}
watchVoices(() => {
  // what was cut off by a card, the mute or a hidden tab does not start again by itself
  if (!voicesAllowed()) until = 0;
  refresh();
});

/** Purrs for so long from now; asked again, she only goes on longer. False when she cannot be heard. */
export function purrFor(seconds: number): boolean {
  until = Math.max(until, Date.now() + seconds * 1000);
  refresh();
  return !!purring;
}

/** A hand on her: the purr grows with `level`, and null takes the hand away. */
export function purrStroke(level: number | null) {
  if (level === null) {
    if (hand === null) return;
    hand = null;
    until = 0;
    slowly = true;
  } else hand = Math.min(1, Math.max(0, level));
  refresh();
}

/** Purrs for as long as `on`, as while she plays with her yarn. */
export function purrWhile(on: boolean) {
  held = on;
  refresh();
}

/** Call from the tap itself, or the browser keeps it silent. False when nothing could be played. */
export function catSays(kind: 'meow' | 'purr'): boolean {
  if (kind === 'purr') return purrFor(PET_PURR_SECONDS);
  // should the recording fail, the made one says it twice as it did before
  return playClip('meow', (ctx, out, at) => { for (const gap of [0, 0.5]) meow(ctx, out, at + gap); });
}
