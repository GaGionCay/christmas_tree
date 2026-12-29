/** When and where a pet leaves a paw print: apart from how the prints are drawn. */

/** A pet as it stands this frame, in the scene's own units. */
export interface Gait {
  /** The middle of the pet, on the ground. */
  x: number;
  z: number;
  /** The way it faces, as a turn about the upright. */
  facing: number;
  /** How far its body is off its usual height. */
  lift: number;
  /** On its feet: not lying, curled up or rolling over. */
  standing: boolean;
  feet: readonly { x: number; z: number }[];
}
export interface Print { x: number; z: number; facing: number; paw: number }

/** Higher than this it is in the air; back under the second, it has landed. */
const AIRBORNE = 0.15, DOWN = 0.05;
/** How far a pet travels before the same paw prints again. */
const STRIDE = 0.22;
/** Further than this in one frame it was put somewhere else, not walked there. */
const LEAPT = 0.6;

export function createStepper() {
  let last: { x: number; z: number } | null = null;
  let airborne = false;
  /** For each paw: how far ahead of the middle it was, where, whether it was swinging forward, and where the pet was when it last printed. */
  let paws: { ahead: number; x: number; z: number; forward: boolean; from: { x: number; z: number } }[] = [];

  /** The paw of the fore pair and of the hind pair that printed last: they take turns. */
  let latest = [-1, -1];

  const aheadOf = (pet: Gait, i: number) => (pet.feet[i].x - pet.x) * Math.sin(pet.facing) + (pet.feet[i].z - pet.z) * Math.cos(pet.facing);
  const restart = (pet: Gait) => {
    latest = [-1, -1];
    paws = pet.feet.map((f, i) => ({ ahead: aheadOf(pet, i), x: f.x, z: f.z, forward: false, from: { x: pet.x, z: pet.z } }));
  };

  return {
    /** Forgets the pet, as when it is put away. */
    reset() { last = null; airborne = false; },
    /** The prints made this frame. `size` is the pet's scale on this screen. */
    step(pet: Gait, size = 1): Print[] {
      const moved = last ? Math.hypot(pet.x - last.x, pet.z - last.z) : Infinity;
      last = { x: pet.x, z: pet.z };
      if (moved > LEAPT) {
        airborne = false;
        restart(pet);
        return [];
      }
      if (pet.lift > AIRBORNE * size) airborne = true;
      if (!pet.standing || (airborne && pet.lift > DOWN * size)) {
        restart(pet);
        return [];
      }
      if (airborne) {
        // all four come down at once
        airborne = false;
        restart(pet);
        return pet.feet.map((f, paw) => ({ x: f.x, z: f.z, facing: pet.facing, paw }));
      }
      const out: Print[] = [];
      pet.feet.forEach((foot, i) => {
        const p = paws[i], ahead = aheadOf(pet, i);
        // the paw has reached as far as it will and starts back: that is where it is set down
        if (p.forward && ahead < p.ahead - 1e-5 && latest[i >> 1] !== i && Math.hypot(pet.x - p.from.x, pet.z - p.from.z) >= STRIDE * size) {
          out.push({ x: p.x, z: p.z, facing: pet.facing, paw: i });
          p.from = { x: pet.x, z: pet.z };
          latest[i >> 1] = i;
        }
        p.forward = ahead > p.ahead + 1e-5;
        p.ahead = ahead;
        p.x = foot.x;
        p.z = foot.z;
      });
      return out;
    },
  };
}
