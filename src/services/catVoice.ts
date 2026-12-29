/**
 * The cat's voice, made with Web Audio so there is no file to fail. It has a context of its own: a tap on
 * the cat must not wake the music, the fireplace or the wind.
 */
import { audioEngine } from './audioEngine';

let ctx: AudioContext | undefined;

/** One "meo": a buzzy tone that rises and falls through a moving mouth-shaped filter. */
function meow(out: AudioNode, at: number) {
  const osc = ctx!.createOscillator(), mouth = ctx!.createBiquadFilter(), gain = ctx!.createGain();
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
function purr(out: AudioNode, at: number) {
  const osc = ctx!.createOscillator(), chop = ctx!.createOscillator(), depth = ctx!.createGain(), shake = ctx!.createGain(), gain = ctx!.createGain();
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
  const { muted, volume } = audioEngine.getSnapshot();
  if (muted || !volume || typeof AudioContext === 'undefined') return false;
  try {
    ctx ??= new AudioContext();
    void ctx.resume()?.catch(() => {});
    const out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.destination);
    const at = ctx.currentTime + 0.02;
    const [voice, gap] = kind === 'meow' ? [meow, 0.5] : [purr, 0.6];
    voice(out, at);
    voice(out, at + gap);
    return true;
  } catch {
    return false; // blocked or out of audio hardware: the cat still answers on screen
  }
}
