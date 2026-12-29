/** The cat's voice, made with Web Audio so there is no file to fail. */
import { sound } from './petVoice';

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

/** Call from the tap itself, or the browser keeps it silent. False when nothing could be played. */
export function catSays(kind: 'meow' | 'purr'): boolean {
  const [voice, gap] = kind === 'meow' ? [meow, 0.5] : [purr, 0.6];
  return sound((ctx, out, at) => {
    voice(ctx, out, at);
    voice(ctx, out, at + gap);
  });
}
