/** The cat's behaviour, apart from how it is drawn: the 3D scene and the flat view share it. */
import type { MusicTheme } from '../services/audioEngine';
import { createTimers, petVisibility } from './pet';

export { POKE_SECONDS, EXCITED_SECONDS } from './pet';

export type CatState = 'sit' | 'orbit_tree' | 'groom_lick' | 'face_wash' | 'curled_sleep' | 'warm_loaf_rest' | 'excited_look_up';

/** Where it sits, as an angle round the trunk (0 is the front): to the right, clear of the boxes. */
export const CAT_HOME = 1.7;
const ORBIT_SECONDS = 20;

/** `rest` is asleep or lounging, as the season has it. */
const ROUTINE = [['sit', 5], ['orbit_tree', ORBIT_SECONDS], ['groom_lick', 6], ['sit', 3], ['face_wash', 6], ['rest', 16]] as const;

/** Nobody curls up against the cold at Tết. */
export const restPose = (theme: MusicTheme): CatState => (theme === 'tet' ? 'warm_loaf_rest' : 'curled_sleep');

export function createCat() {
  const clock = createTimers(ROUTINE);
  let purr = false;
  const cat = {
    theme: 'noel' as MusicTheme,
    /** With motion reduced it never sets off round the tree. */
    still: false,
    /** Where it rests, as `CAT_HOME`; a narrow screen brings it round to the front. */
    home: CAT_HOME,
    get state(): CatState {
      if (clock.excited > 0) return 'excited_look_up';
      const name = clock.name;
      return name === 'rest' ? restPose(cat.theme) : name === 'orbit_tree' && cat.still ? 'sit' : name;
    },
    /** Its angle round the trunk. Stopped on the way, it waits where it got to. */
    get angle() {
      return clock.name === 'orbit_tree' && !cat.still ? cat.home + (clock.elapsed / ORBIT_SECONDS) * Math.PI * 2 : cat.home;
    },
    /** Seconds left of the answer to a tap. */
    get poked() { return clock.poked; },
    advance: (seconds: number) => clock.advance(seconds),
    /** A new tree to look at. */
    excite: () => clock.excite(),
    /** A tap: says which sound it makes. Dozing, it only purrs; awake, it takes turns. */
    poke(): 'meow' | 'purr' {
      const asleep = cat.state === 'curled_sleep' || cat.state === 'warm_loaf_rest';
      clock.touch();
      purr = !purr;
      return asleep || !purr ? 'purr' : 'meow';
    },
  };
  return cat;
}
export type CatBrain = ReturnType<typeof createCat>;

export const catVisibility = petVisibility('merryconnect.v1.cat');
