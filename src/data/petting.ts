/** How petting goes, all in one place. */
import type { PetId } from './food';

export const PET_ASK = {
  /** Seconds to the first request, the least and the most. */
  first: [50, 70] as const,
  /** From one request to the next. */
  gap: [180, 300] as const,
  /** How long it waits for a hand before giving up. */
  lasts: 15,
};

/**
 * Where each pet likes it best. `part` is what the spot moves with, `at` is from that part's middle in the
 * model's own units, and `radius` is how far round it counts, in the scene's units.
 */
export const FAVORITE_SPOTS: Record<PetId, { part: 'head' | 'body'; at: [number, number, number]; radius: number }> = {
  cat: { part: 'head', at: [0, -0.1, 0.1], radius: 0.17 }, // under the chin
  dog: { part: 'body', at: [0, 0.2, 0.02], radius: 0.26 }, // the belly
};
