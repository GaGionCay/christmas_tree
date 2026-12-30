/**
 * The shape of the pate in a bowl, in the scene's units from the bowl's middle. It is a low mound, and every
 * lick lowers it only where the tongue came down. Pure sums, so the bowl, the tongue and the tests agree.
 */

/** How far out the mound reaches. */
export const PATE_R = 0.112;
/** The reach of one lick: bare in the middle, sloping back up to the rest. */
export const LICK_CORE = 0.038, LICK_EDGE = 0.056;

/** A ring of so many spots, so far out. */
const ring = (n: number, r: number) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
});

/**
 * Where the licks land: two rings, close enough that nothing is missed between them. They are taken from the
 * last to the first, so from the near side, as `PILE` is.
 */
export const LICKS: readonly { x: number; z: number }[] = [...ring(6, 0.032), ...ring(12, 0.09)].sort((a, b) => b.z - a.z);

/** The pate under `x, z` before anything has had it. */
const whole = (x: number, z: number) => 0.058 - 0.012 * ((x * x + z * z) / (PATE_R * PATE_R));
/** Just under the china, so that nothing shows where it is all gone. */
export const bare = (x: number, z: number) => 0.018 + 0.004 * Math.min(1, Math.hypot(x, z) / 0.12);

/** How high the pate stands at `x, z` with `left` licks still to come. */
export function pateHeight(x: number, z: number, left: number) {
  const top = whole(x, z), floor = bare(x, z);
  let height = top;
  for (let i = left; i < LICKS.length; i++) {
    const u = Math.min(1, Math.max(0, (Math.hypot(x - LICKS[i].x, z - LICKS[i].z) - LICK_CORE) / (LICK_EDGE - LICK_CORE)));
    height = Math.min(height, floor + (top - floor) * u * u * (3 - 2 * u));
  }
  return height;
}
