/**
 * Where the pets are heard. They have an audio context of their own: a tap on one must not wake the music,
 * the fireplace or the wind.
 */
import { audioEngine } from './audioEngine';

let ctx: AudioContext | undefined;

/** Call from any tap or key, so that a pet can later be heard without one; browsers allow sound no other way. */
export function wakeVoices() {
  if (audioEngine.getSnapshot().muted || typeof AudioContext === 'undefined') return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume()?.catch(() => {});
  } catch { /* stays quiet */ }
}

/** Whether a sound nobody tapped for would be heard now, rather than held back and let out later. */
export const voicesAwake = () => ctx?.state === 'running';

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
