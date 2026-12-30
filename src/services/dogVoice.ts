/** The corgi's voice: a recorded bark, and voices made with Web Audio for the rest. */
import { playClip, sound } from './petVoice';

/** One "gâu": a rough tone that drops fast, through an open-mouthed filter. */
function woof(ctx: AudioContext, out: AudioNode, at: number) {
  const osc = ctx.createOscillator(), mouth = ctx.createBiquadFilter(), gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(230, at);
  osc.frequency.exponentialRampToValueAtTime(430, at + 0.03);
  osc.frequency.exponentialRampToValueAtTime(170, at + 0.16);
  mouth.type = 'bandpass';
  mouth.Q.value = 1.6;
  mouth.frequency.setValueAtTime(650, at);
  mouth.frequency.linearRampToValueAtTime(1100, at + 0.05);
  mouth.frequency.linearRampToValueAtTime(500, at + 0.16);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.9, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
  osc.connect(mouth).connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + 0.2);
}

/** One happy breath: a puff of hiss. */
function pant(ctx: AudioContext, out: AudioNode, at: number) {
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.12), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = 1400;
  band.Q.value = 0.8;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.35, at + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  src.connect(band).connect(gain).connect(out);
  src.start(at);
}

/** Call from the tap itself, or the browser keeps it silent. False when nothing could be played. */
export function dogSays(kind: 'woof' | 'pant'): boolean {
  // one bark; should the recording fail, the made one says it twice as it did before
  if (kind === 'woof') return playClip('bark', (ctx, out, at) => { for (const gap of [0, 0.26]) woof(ctx, out, at + gap); });
  return sound((ctx, out, at) => { for (let i = 0; i < 5; i++) pant(ctx, out, at + i * 0.17); });
}
