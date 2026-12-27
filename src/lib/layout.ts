import type { TreePos, TreeStyle } from '../types.js';
import type { Silhouette } from './archetypes.js';

export const BOTTOM_Y = 0.75;
export const TOP_Y = 4.9;
const BASE_R: Record<TreeStyle, number> = { pine: 1.9, frosted: 1.9, wood: 1.8, slim: 1.3, tiered: 1.85 };
export const TIERS = 4;
/** Radius of each level, bottom up, for the stacked archetypes. */
export const STEPS = { mechanical_gear: [1.7, 1.42, 1.14, 0.86, 0.58], pastry_cake: [1.75, 1.34, 0.96, 0.6] };
/** Height and radius of the bonsai's three clouds of leaves. */
const PADS = [[0.2, 1.5], [0.53, 1.15], [0.86, 0.75]];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const yAt = (h: number) => BOTTOM_Y + h * (TOP_Y - BOTTOM_Y);
export function radiusAt(shape: Silhouette, h: number): number {
  const t = clamp(h, 0, 1);
  switch (shape) {
    case 'mechanical_gear':
    case 'pastry_cake': {
      // looks a little below, so a card just above a ledge still hangs clear of the wider level under it
      const steps = STEPS[shape];
      return steps[Math.floor(clamp(t - 0.05, 0, 0.999) * steps.length)] + 0.12;
    }
    case 'candy_spiral': return 1.55 * (1 - t) + 0.17;
    case 'minimal_bonsai':
      return Math.max(0.55 * (1 - t) + 0.2, ...PADS.map(([at, r]) => r * Math.sqrt(Math.max(0, 1 - ((t - at) / 0.15) ** 2))));
    case 'aurora_crystal': return (t < 0.25 ? 0.95 + t * 2 : 1.45 * ((1 - t) / 0.75) + (t - 0.25) * 0.55) + 0.12;
  }
  // tiered trees flare at the foot of each tier and pinch towards its top
  const tier = shape === 'tiered' ? 1.28 - ((clamp(h, 0, 0.999) * TIERS) % 1) * 0.8 : 1;
  return BASE_R[shape] * (1 - t) * tier + 0.12;
}
/** Smooth [bottom, top] radii of a cone inside each archetype. */
const HULLS = { mechanical_gear: [1.55, 0.55], pastry_cake: [1.65, 0.55], candy_spiral: [1.57, 0.12], minimal_bonsai: [0.9, 0.3], aurora_crystal: [1.1, 0.15] };
/** Smooth cone that stays inside the foliage: the click and drag surface. */
export const hullRadius = (shape: Silhouette, h: number) => {
  if (shape in HULLS) {
    const [bottom, top] = HULLS[shape as keyof typeof HULLS];
    return bottom + (top - bottom) * clamp(h, 0, 1);
  }
  return BASE_R[shape as TreeStyle] * (1 - clamp(h, 0, 1)) * (shape === 'tiered' ? 0.48 : 1) + 0.12;
};

export function pointOnTree(style: Silhouette, pos: TreePos, out = 0.16): [number, number, number] {
  const r = radiusAt(style, pos.h) + out;
  return [Math.sin(pos.a) * r, yAt(pos.h), Math.cos(pos.a) * r];
}

export function posFromPoint(x: number, y: number, z: number): TreePos {
  return { h: clamp((y - BOTTOM_Y) / (TOP_Y - BOTTOM_Y), 0.02, 0.86), a: Math.atan2(x, z) };
}

/** Golden-angle placement: picks the candidate farthest from the cards already hung. */
export function freeSpot(style: Silhouette, taken: TreePos[]): TreePos {
  let best: TreePos = { h: 0.3, a: 0 };
  let bestScore = -1;
  for (let i = 0; i < 40; i++) {
    const h = 0.06 + ((i * 0.618034) % 1) * 0.72;
    const a = Math.atan2(Math.sin(i * 2.39996), Math.cos(i * 2.39996));
    const p = pointOnTree(style, { h, a });
    let near = 99;
    for (const t of taken) {
      const q = pointOnTree(style, t);
      near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    }
    // slight preference for the side facing the viewer
    const score = near + Math.cos(a) * 0.15;
    if (score > bestScore) { bestScore = score; best = { h, a }; }
  }
  return best;
}
