import type { Occasion } from '../types';

/** Whether the background should hold still: by the user's wish, or because the device is weak. */
export const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Two cores or 2 GB of memory at most. Browsers that report neither are taken to be capable. */
export function lowPower() {
  const n = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  return (n?.hardwareConcurrency || 8) <= 2 || (n?.deviceMemory ?? 8) <= 2;
}

export const stillBackground = () => reducedMotion() || lowPower();

/**
 * How many things drift over the tree. Tết has blossom petals in a haze of gold dust: about 250 on a phone,
 * 500 on a computer. The others keep their falling flakes and a few glints.
 */
export function particleCounts(occasion: Occasion | undefined, coarse: boolean) {
  if (occasion === 'tet') return coarse ? { falling: 70, glints: 180 } : { falling: 140, glints: 360 };
  return { falling: occasion ? 70 : 130, glints: 26 };
}
