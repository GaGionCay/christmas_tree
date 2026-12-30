/**
 * Where the pets are heard. They have an audio context of their own: a tap on one must not wake the music,
 * the fireplace or the wind. They speak with recordings; a voice made with Web Audio stands in for any that
 * cannot be loaded.
 */
import { audioEngine } from './audioEngine';

/** Trimmed and balanced copies; the original recordings are not part of the app or the repository. */
export const CLIPS = { meow: './media/sounds/pets/meow.mp3', bark: './media/sounds/pets/bark.mp3', purr: './media/sounds/pets/purr.mp3' };
export type Clip = keyof typeof CLIPS;
/** The part of the purr's file that goes round, in seconds. */
export const PURR_LOOP = [0.3, 4.3] as const;

export type Synth = (ctx: AudioContext, out: AudioNode, at: number) => void;

let ctx: AudioContext | undefined;
let cardOpen = false;
const watchers = new Set<() => void>();
const clips = new Map<Clip, Promise<AudioBuffer | null>>();

/** Whether a pet may be heard just now: not when muted, with a card open, or from a hidden tab. */
export function voicesAllowed() {
  const { muted, volume } = audioEngine.getSnapshot();
  return !muted && volume > 0 && !cardOpen && !(typeof document !== 'undefined' && document.hidden) && typeof AudioContext !== 'undefined';
}

/** Told when any of that may have changed. */
export function watchVoices(fn: () => void) {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}
const changed = () => watchers.forEach((f) => f());
audioEngine.subscribe(changed);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', changed);

/** A card, a gift or the finale is on the screen. */
export function setCardOpen(open: boolean) {
  if (cardOpen === open) return;
  cardOpen = open;
  changed();
}

/** The context, running if the browser will have it; null where there can be none. */
function awake() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume()?.catch(() => {});
    return ctx;
  } catch {
    return null; // blocked or out of audio hardware: the pet still answers on screen
  }
}

function load(name: Clip, context: AudioContext) {
  let clip = clips.get(name);
  if (!clip) {
    clip = fetch(CLIPS[name])
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((bytes) => context.decodeAudioData(bytes))
      .catch(() => {
        clips.delete(name); // tried again next time
        return null;
      });
    clips.set(name, clip);
  }
  return clip;
}

/** Call from any tap or key, so that a pet can later be heard without one; browsers allow sound no other way. */
export function wakeVoices() {
  if (audioEngine.getSnapshot().muted || typeof AudioContext === 'undefined') return;
  const context = awake();
  if (context) for (const name of Object.keys(CLIPS) as Clip[]) void load(name, context);
}

/** Whether a sound nobody tapped for would be heard now, rather than held back and let out later. */
export const voicesAwake = () => ctx?.state === 'running';

/** A way into the speakers at the chosen volume. */
function outlet(context: AudioContext, level: number) {
  const gain = context.createGain();
  gain.gain.value = level;
  gain.connect(context.destination);
  return gain;
}

/** Plays a recording once. Call from the tap itself, or the browser keeps it silent. False when nothing could be played. */
export function playClip(name: Clip, synth: Synth): boolean {
  if (!voicesAllowed()) return false;
  const context = awake();
  if (!context) return false;
  void load(name, context).then((buffer) => {
    if (!voicesAllowed()) return;
    const out = outlet(context, audioEngine.getSnapshot().volume);
    if (!buffer) return synth(context, out, context.currentTime + 0.02);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.start();
  }).catch(() => {});
  return true;
}

/** Plays a made sound, one with no recording. */
export function sound(play: Synth): boolean {
  if (!voicesAllowed()) return false;
  const context = awake();
  if (!context) return false;
  try {
    play(context, outlet(context, audioEngine.getSnapshot().volume), context.currentTime + 0.02);
    return true;
  } catch {
    return false;
  }
}

export interface Loop { volume: (level: number, seconds?: number) => void; stop: () => void }
const FADE_IN = 0.4, FADE_OUT = 0.6;

/** Plays a recording round and round, fading in, until stopped. Null when nothing could be played. */
export function loopClip(name: Clip, [from, to]: readonly [number, number], synth: Synth, every: number): Loop | null {
  if (!voicesAllowed()) return null;
  const context = awake();
  if (!context) return null;
  let level = audioEngine.getSnapshot().volume, stopped = false;
  const out = outlet(context, 0);
  let source: AudioBufferSourceNode | undefined, beat: ReturnType<typeof setInterval> | undefined;
  const ramp = (value: number, seconds: number) => {
    const now = context.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(value, now + seconds);
  };
  void load(name, context).then((buffer) => {
    if (stopped) return;
    ramp(level, FADE_IN);
    if (buffer) {
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = from;
      source.loopEnd = to;
      source.connect(out);
      source.start(0, from);
    } else {
      const again = () => synth(context, out, context.currentTime + 0.02);
      again();
      beat = setInterval(again, every * 1000);
    }
  }).catch(() => {});
  return {
    volume: (next, seconds = 0.1) => {
      if (next === level || stopped) return;
      level = next;
      ramp(level, seconds);
    },
    stop: () => {
      stopped = true;
      clearInterval(beat);
      ramp(0, FADE_OUT);
      try { source?.stop(context.currentTime + FADE_OUT); } catch { /* never started */ }
    },
  };
}
