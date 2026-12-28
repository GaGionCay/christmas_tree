/** The maths of the tap-the-sky fireworks, apart from the canvas that draws them. */

export interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; color: string; still: boolean; dim?: number }

export const BURSTS_PER_SECOND = 3;
export const VOLLEY_BURSTS = 6;
/** Far enough apart for a volley to stay within the burst limit. */
export const VOLLEY_GAP_MS = 400;

/** Phones get smaller and fewer bursts. */
export const sparkBudget = (coarse: boolean) => (coarse ? { burst: 60, total: 300 } : { burst: 90, total: 600 });

/** Lets at most `max` bursts through in any second, however fast the taps come. */
export function burstLimiter(max = BURSTS_PER_SECOND, windowMs = 1000) {
  let times: number[] = [];
  return (now: number) => {
    times = times.filter((t) => now - t < windowMs);
    if (times.length >= max) return false;
    times.push(now);
    return true;
  };
}

/** `still` is for reduced motion: a small ring that fades in and out without moving or flashing. */
export function burst(x: number, y: number, count: number, colors: string[], still: boolean, random = Math.random): Spark[] {
  const main = colors[Math.floor(random() * colors.length)];
  const second = colors[Math.floor(random() * colors.length)];
  return Array.from({ length: still ? 18 : count }, (_, i) => {
    const color = i % 3 ? main : second;
    const a = (i / (still ? 18 : count)) * Math.PI * 2;
    if (still) return { x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: 0, vy: 0, age: 0, life: 1.6, color, still };
    const speed = 40 + Math.sqrt(random()) * 150;
    return { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, age: 0, life: 0.9 + random() * 0.6, color, still };
  });
}

/** The oldest sparks make room for new ones. */
export const addSparks = (sparks: Spark[], fresh: Spark[], total: number) => [...sparks, ...fresh].slice(-total);

/** Moves every spark on by `dt` seconds and drops the spent ones. */
export function stepSparks(sparks: Spark[], dt: number): Spark[] {
  const drag = Math.pow(0.25, dt);
  for (const s of sparks) {
    s.age += dt;
    if (s.still) continue;
    s.vx *= drag;
    s.vy = s.vy * drag + 60 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  return sparks.filter((s) => s.age < s.life);
}

export const sparkAlpha = (s: Spark) =>
  (s.still ? Math.sin((s.age / s.life) * Math.PI) * 0.7 : 1 - (s.age / s.life) ** 2) * (s.dim ?? 1);

/** A burst far off: smaller, slower, fainter, and without a sound. */
export const distantBurst = (x: number, y: number, count: number, colors: string[], random = Math.random): Spark[] =>
  burst(x, y, Math.round(count / 2), colors, false, random).map((s) => ({ ...s, vx: s.vx * 0.5, vy: s.vy * 0.5, dim: 0.7 }));
