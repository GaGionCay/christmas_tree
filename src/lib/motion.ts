/** Whether the background should hold still: by the user's wish, or because the device is weak. */
export const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Two cores or 2 GB of memory at most. Browsers that report neither are taken to be capable. */
export function lowPower() {
  const n = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  return (n?.hardwareConcurrency || 8) <= 2 || (n?.deviceMemory ?? 8) <= 2;
}

export const stillBackground = () => reducedMotion() || lowPower();
