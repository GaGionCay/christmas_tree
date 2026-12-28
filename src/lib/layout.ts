import type { TreePos, TreeStyle } from '../types.js';
import type { Silhouette } from './archetypes.js';

export const BOTTOM_Y = 0.75;
export const TOP_Y = 4.9;
const BASE_R: Record<TreeStyle, number> = { pine: 1.9, frosted: 1.9, wood: 1.8, slim: 1.3, tiered: 1.85 };
export const TIERS = 4;
/** Radius of each level, bottom up, for the stacked archetypes. */
export const STEPS = { mechanical_gear: [1.7, 1.42, 1.14, 0.86, 0.58], pastry_cake: [1.75, 1.34, 0.96, 0.6] };
/** Centre height and radius of the snowman's three balls. */
export const SNOWBALLS = [[1.18, 1.25], [2.85, 0.9], [3.95, 0.6]];
/** The glass of the snow globe, and the height of the wooden base it sits on. */
export const GLOBE = { y: 2.95, r: 1.72, base: 1.45 };
/** Half width and depth of the gingerbread walls and roof, and the roof's edge and ridge heights. */
export const HOUSE = { wallX: 1.1, wallZ: 0.95, eaveX: 1.38, eaveZ: 1.12, eave: 2.4, ridge: 4.75 };
/** Radius of the sakura canopy against height `h`. */
const CANOPY = [[0, 0.7], [0.15, 0.7], [0.25, 1.25], [0.4, 1.55], [0.6, 1.65], [0.8, 1.2], [0.95, 0.55], [1, 0.5]];
/** The boxes of the gift tower, bottom up. */
export const TOWER = [
  { y: 0, height: 1.3, half: 1.05, yaw: 0.1, tilt: 0, x: 0 },
  { y: 1.3, height: 1.15, half: 0.86, yaw: -0.28, tilt: 0.05, x: 0.08 },
  { y: 2.45, height: 1, half: 0.68, yaw: 0.35, tilt: -0.06, x: -0.06 },
  { y: 3.45, height: 0.85, half: 0.5, yaw: -0.15, tilt: 0.07, x: 0.05 },
];
/** Height and radius of the bonsai's three clouds of leaves. */
const PADS = [[0.2, 1.5], [0.53, 1.15], [0.86, 0.75]];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const yAt = (h: number) => BOTTOM_Y + h * (TOP_Y - BOTTOM_Y);
/** Widest a ball reaches within a card's height of `y`. */
const ballAt = (y: number, centre: number, r: number) => {
  const d = Math.max(0, Math.abs(y - centre) - 0.2);
  return d < r ? Math.sqrt(r * r - d * d) : 0;
};

/** Distance from the axis to the surface at height `h`, in the direction `a` for shapes that are not round. */
export function radiusAt(shape: Silhouette, h: number, a = 0): number {
  const t = clamp(h, 0, 1);
  switch (shape) {
    case 'mechanical_gear':
    case 'pastry_cake': {
      // looks a little below, so a card just above a ledge still hangs clear of the wider level under it
      const steps = STEPS[shape];
      return steps[Math.floor(clamp(t - 0.05, 0, 0.999) * steps.length)] + 0.12;
    }
    case 'snowman': {
      const y = yAt(t);
      let r = Math.max(0.6, ...SNOWBALLS.map(([at, size]) => ballAt(y, at, size))) + 0.1;
      // the carrot nose at the front, and the stick arms at the sides
      if (y > 3.6 && y < 4.35 && Math.cos(a) > 0.8) r = Math.max(r, 0.98);
      if (y > 2.6 && y < 3.7 && Math.abs(Math.sin(a)) > 0.93) r = Math.max(r, 1.4);
      return r;
    }
    case 'snow_globe': {
      const y = yAt(t);
      return y < GLOBE.base + 0.25 ? 1.62 : Math.max(0.6, ballAt(y, GLOBE.y, GLOBE.r)) + 0.08;
    }
    case 'gingerbread_house': {
      // looks a little below, where the sloping roof is wider
      const y = yAt(t) - 0.15;
      const roof = y > HOUSE.eave - 0.45;
      let x = roof ? HOUSE.eaveX * clamp((HOUSE.ridge - y) / (HOUSE.ridge - HOUSE.eave), 0.1, 1) : HOUSE.wallX;
      // the chimney, back right
      if (y > 3 && y < 4.6 && Math.sin(a) > 0 && Math.cos(a) < 0) x = Math.max(x, 0.95);
      const z = roof ? HOUSE.eaveZ : HOUSE.wallZ;
      return Math.min(x / Math.abs(Math.sin(a)), z / Math.abs(Math.cos(a))) + 0.08;
    }
    case 'sakura_lantern':
    case 'blossom_tet': {
      const i = Math.max(1, CANOPY.findIndex(([at]) => at >= t));
      const [h0, r0] = CANOPY[i - 1], [h1, r1] = CANOPY[i];
      return r0 + ((r1 - r0) * (t - h0)) / (h1 - h0);
    }
    case 'gift_tower': {
      const y = yAt(t);
      return Math.max(0.5, ...TOWER.filter((b) => y > b.y - 0.25 && y < b.y + b.height + 0.25)
        .map((b) => b.half / Math.max(Math.abs(Math.sin(a - b.yaw)), Math.abs(Math.cos(a - b.yaw))) + Math.abs(b.x) + 0.06));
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
const HULLS = { mechanical_gear: [1.55, 0.55], pastry_cake: [1.65, 0.55], candy_spiral: [1.57, 0.12], minimal_bonsai: [0.9, 0.3], aurora_crystal: [1.1, 0.15],
  snowman: [0.95, 0.4], snow_globe: [1.3, 0.6], gingerbread_house: [0.9, 0.12], sakura_lantern: [0.4, 0.25], gift_tower: [0.9, 0.4], blossom_tet: [0.4, 0.25],
};
/** Smooth cone that stays inside the foliage: the click and drag surface. */
export const hullRadius = (shape: Silhouette, h: number) => {
  if (shape in HULLS) {
    const [bottom, top] = HULLS[shape as keyof typeof HULLS];
    return bottom + (top - bottom) * clamp(h, 0, 1);
  }
  return BASE_R[shape as TreeStyle] * (1 - clamp(h, 0, 1)) * (shape === 'tiered' ? 0.48 : 1) + 0.12;
};

export function pointOnTree(style: Silhouette, pos: TreePos, out = 0.16): [number, number, number] {
  const r = radiusAt(style, pos.h, pos.a) + out;
  return [Math.sin(pos.a) * r, yAt(pos.h), Math.cos(pos.a) * r];
}

export function posFromPoint(x: number, y: number, z: number): TreePos {
  return { h: clamp((y - BOTTOM_Y) / (TOP_Y - BOTTOM_Y), 0.02, 0.86), a: Math.atan2(x, z) };
}

/**
 * The place on the tree under a point of the flat drawing, which shows only height and left to right.
 * A card stays on the side of the tree it was on.
 */
export function posFromFlat(shape: Silhouette, x: number, y: number, was: TreePos, out = 0.16): TreePos {
  const h = clamp((y - BOTTOM_Y) / (TOP_Y - BOTTOM_Y), 0.02, 0.86);
  const back = Math.cos(was.a) < 0;
  let a = back ? Math.PI : 0;
  // some shapes are wider in one direction than another, so the angle is refined against its own radius
  for (let i = 0; i < 4; i++) {
    const s = Math.asin(clamp(x / (radiusAt(shape, h, a) + out), -1, 1));
    a = back ? Math.PI - s : s;
  }
  return { h, a: Math.atan2(Math.sin(a), Math.cos(a)) };
}

/** Where a new card would hide what makes the shape: a face, a door, the scene in the globe, a bare trunk. */
export function hidesFeature(shape: Silhouette, { h, a }: TreePos): boolean {
  switch (shape) {
    case 'snowman': return h > 0.64 && Math.cos(a) > 0.6;
    case 'snow_globe': return h > 0.18 && h < 0.85 && Math.cos(a) > 0.5;
    case 'gingerbread_house': return h < 0.36 && Math.cos(a) > 0.85;
    case 'sakura_lantern':
    case 'blossom_tet': return h < 0.22;
    default: return false;
  }
}

/** Golden-angle placement: picks the candidate farthest from the cards already hung. */
export function freeSpot(style: Silhouette, taken: TreePos[]): TreePos {
  let best: TreePos = { h: 0.3, a: 0 };
  let bestScore = -1;
  for (let i = 0; i < 40; i++) {
    const h = 0.06 + ((i * 0.618034) % 1) * 0.72;
    const a = Math.atan2(Math.sin(i * 2.39996), Math.cos(i * 2.39996));
    if (hidesFeature(style, { h, a })) continue;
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
