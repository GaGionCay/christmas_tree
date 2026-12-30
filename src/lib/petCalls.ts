/**
 * When the pets speak up: each now and then of its own accord, and when something asks them to. Never both at
 * once: a call waits its turn.
 */
import type { PetId } from '../data/food';

/** Seconds between a pet's idle calls, the least and the most. */
export const CALL_GAP = [40, 90] as const;
/** The least from one call to the next, whoever makes it. */
export const APART = 1.5;

export function createCalls(say: (pet: PetId) => void, random: () => number = Math.random) {
  const wait = () => CALL_GAP[0] + random() * (CALL_GAP[1] - CALL_GAP[0]);
  const idle = { cat: wait(), dog: wait() };
  const queue: PetId[] = [];
  let quiet = 0;
  const call = (pet: PetId) => {
    // it has just spoken, so the next idle call is a full wait away
    idle[pet] = wait();
    if (!queue.includes(pet)) queue.push(pet);
  };
  return {
    call,
    /** `able` says which may call of its own accord; one that may not waits until it can. */
    advance(seconds: number, able: Record<PetId, boolean>) {
      quiet = Math.max(0, quiet - seconds);
      for (const pet of ['cat', 'dog'] as const) {
        idle[pet] = Math.max(0, idle[pet] - seconds);
        if (!idle[pet] && able[pet]) call(pet);
      }
      if (!quiet && queue.length) {
        say(queue.shift()!);
        quiet = APART;
      }
    },
    /** Forgets what was waiting to be said. */
    drop() { queue.length = 0; },
  };
}
