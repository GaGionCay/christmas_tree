import type { TreePos, TreeStyle } from '../types.js';

export const BOTTOM_Y = 0.75;
export const TOP_Y = 4.9;
const BASE_R: Record<TreeStyle, number> = { pine: 1.9, frosted: 1.9, wood: 1.8, slim: 1.3, tiered: 1.85 };
export const TIERS = 4;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const yAt = (h: number) => BOTTOM_Y + h * (TOP_Y - BOTTOM_Y);
const linearR = (style: TreeStyle, h: number) => BASE_R[style] * (1 - clamp(h, 0, 1));
export function radiusAt(style: TreeStyle, h: number) {
  // tiered trees flare at the foot of each tier and pinch towards its top
  const tier = style === 'tiered' ? 1.28 - ((clamp(h, 0, 0.999) * TIERS) % 1) * 0.8 : 1;
  return linearR(style, h) * tier + 0.12;
}
/** Smooth cone that stays inside the foliage: the click and drag surface. */
export const hullRadius = (style: TreeStyle, h: number) => linearR(style, h) * (style === 'tiered' ? 0.48 : 1) + 0.12;

export function pointOnTree(style: TreeStyle, pos: TreePos, out = 0.16): [number, number, number] {
  const r = radiusAt(style, pos.h) + out;
  return [Math.sin(pos.a) * r, yAt(pos.h), Math.cos(pos.a) * r];
}

export function posFromPoint(x: number, y: number, z: number): TreePos {
  return { h: clamp((y - BOTTOM_Y) / (TOP_Y - BOTTOM_Y), 0.02, 0.86), a: Math.atan2(x, z) };
}

/** Golden-angle placement: picks the candidate farthest from the cards already hung. */
export function freeSpot(style: TreeStyle, taken: TreePos[]): TreePos {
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
