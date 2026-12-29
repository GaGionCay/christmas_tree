/** The cat's behaviour, apart from how it is drawn: the 3D scene and the flat view share it. */
import type { MusicTheme } from '../services/audioEngine';

export type CatState = 'sit' | 'orbit_tree' | 'groom_lick' | 'face_wash' | 'curled_sleep' | 'warm_loaf_rest' | 'excited_look_up';

/** Where it sits, as an angle round the trunk (0 is the front): to the right, clear of the boxes. */
export const CAT_HOME = 1.7;
export const EXCITED_SECONDS = 4;
export const POKE_SECONDS = 1.8;
const ORBIT_SECONDS = 20;

/** `rest` is asleep or lounging, as the season has it. */
const ROUTINE = [['sit', 5], ['orbit_tree', ORBIT_SECONDS], ['groom_lick', 6], ['sit', 3], ['face_wash', 6], ['rest', 16]] as const;

/** Nobody curls up against the cold at Tết. */
export const restPose = (theme: MusicTheme): CatState => (theme === 'tet' ? 'warm_loaf_rest' : 'curled_sleep');

export function createCat() {
  let step = 0, elapsed = 0, excited = 0, poked = 0, purr = false;
  const cat = {
    theme: 'noel' as MusicTheme,
    /** With motion reduced it never sets off round the tree. */
    still: false,
    /** Where it rests, as `CAT_HOME`; a narrow screen brings it round to the front. */
    home: CAT_HOME,
    get state(): CatState {
      if (excited > 0) return 'excited_look_up';
      const [name] = ROUTINE[step];
      return name === 'rest' ? restPose(cat.theme) : name === 'orbit_tree' && cat.still ? 'sit' : name;
    },
    /** Its angle round the trunk. Stopped on the way, it waits where it got to. */
    get angle() {
      return ROUTINE[step][0] === 'orbit_tree' && !cat.still ? cat.home + (elapsed / ORBIT_SECONDS) * Math.PI * 2 : cat.home;
    },
    /** Seconds left of the answer to a tap. */
    get poked() { return poked; },
    advance(seconds: number) {
      // a tab left alone comes back where it was, not minutes of routine later
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      poked = Math.max(0, poked - dt);
      if (excited > 0) { excited = Math.max(0, excited - dt); return; }
      elapsed += dt;
      if (elapsed < ROUTINE[step][1]) return;
      step = (step + 1) % ROUTINE.length;
      elapsed = 0;
    },
    /** A new tree to look at. */
    excite() { excited = EXCITED_SECONDS; },
    /** A tap: says which sound it makes. Dozing, it only purrs; awake, it takes turns. */
    poke(): 'meow' | 'purr' {
      const asleep = cat.state === 'curled_sleep' || cat.state === 'warm_loaf_rest';
      poked = POKE_SECONDS;
      purr = !purr;
      return asleep || !purr ? 'purr' : 'meow';
    },
  };
  return cat;
}
export type CatBrain = ReturnType<typeof createCat>;

const KEY = 'merryconnect.v1.cat';
const listeners = new Set<() => void>();
let shown = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
export const catVisibility = {
  subscribe: (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn); },
  get: () => shown,
  set(next: boolean) {
    shown = next;
    try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* kept for this visit only */ }
    listeners.forEach((f) => f());
  },
};
