/**
 * Where the pets are heard. They have an audio context of their own: a tap on one must not wake the music,
 * the fireplace or the wind.
 */
import { audioEngine } from './audioEngine';

let ctx: AudioContext | undefined;

export function sound(play: (ctx: AudioContext, out: AudioNode, at: number) => void): boolean {
  const { muted, volume } = audioEngine.getSnapshot();
  if (muted || !volume || typeof AudioContext === 'undefined') return false;
  try {
    ctx ??= new AudioContext();
    void ctx.resume()?.catch(() => {});
    const out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.destination);
    play(ctx, out, ctx.currentTime + 0.02);
    return true;
  } catch {
    return false; // blocked or out of audio hardware: the pet still answers on screen
  }
}
