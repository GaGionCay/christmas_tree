/** The corgi's behaviour, apart from how it is drawn, and how it keeps out of the cat's way. */
import { createTimers, petVisibility } from './pet';

export type DogState = 'sit' | 'pant' | 'walk' | 'sniff' | 'lie' | 'wiggle';

/** Where it rests, as an angle round the trunk (0 is the front): to the left, across from the cat. */
export const DOG_HOME = -1.35;
/** The cat this near on its lap, in radians, and the dog stands aside for it. */
export const MAKE_WAY = 1.35;
/** Seconds to step out of the path, or back into it. */
const STEP_SECONDS = 1.6;

const ROUTINE = [['sit', 5], ['pant', 5], ['walk', 7], ['sniff', 5], ['sit', 3], ['lie', 14], ['wiggle', 3]] as const;

/** Where the cat is, as far as the dog cares. */
export interface Passer { angle: number; home: number }

export function createDog() {
  const clock = createTimers(ROUTINE);
  let pant = true, aside = 0, stepping = 0;
  const dog = {
    /** With motion reduced it neither walks nor wiggles. */
    still: false,
    home: DOG_HOME,
    /** How far along the path its little walk takes it, towards the front. */
    range: 0.5,
    get state(): DogState {
      if (!dog.still && (clock.excited > 0 || clock.poked > 0)) return 'wiggle';
      if (stepping) return 'walk';
      if (aside > 0) return 'sit';
      const name = clock.name;
      return dog.still && (name === 'walk' || name === 'wiggle') ? 'sit' : name;
    },
    get angle() {
      if (clock.name !== 'walk' || dog.still) return dog.home;
      return dog.home + Math.sin((clock.elapsed / ROUTINE[2][1]) * Math.PI) * dog.range;
    },
    /** On its walk: 1 going out from home, -1 coming back. */
    get heading() { return clock.elapsed < ROUTINE[2][1] / 2 ? 1 : -1; },
    /** 0 in its place, 1 right out of the cat's way. */
    get aside() { return aside; },
    /** 1 while stepping out, -1 while coming back, else 0. */
    get stepping() { return stepping; },
    get poked() { return clock.poked; },
    advance(seconds: number, cat?: Passer) {
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      const lapping = !!cat && Math.abs(cat.angle - cat.home) > 1e-6;
      const gap = cat ? Math.atan2(Math.sin(cat.angle - dog.angle), Math.cos(cat.angle - dog.angle)) : Math.PI;
      const goal = lapping && Math.abs(gap) < MAKE_WAY ? 1 : 0;
      stepping = Math.sign(goal - aside);
      if (stepping) aside = Math.min(1, Math.max(0, aside + (stepping * dt) / STEP_SECONDS));
      clock.advance(seconds, aside > 0);
    },
    excite: () => clock.excite(),
    /** A tap: says which sound it makes, by turns. */
    poke(): 'woof' | 'pant' {
      clock.touch();
      pant = !pant;
      return pant ? 'pant' : 'woof';
    },
  };
  return dog;
}
export type DogBrain = ReturnType<typeof createDog>;

export const dogVisibility = petVisibility('merryconnect.v1.dog');
