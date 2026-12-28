/** Flat drawings of the non-pine archetypes, for the 2D view, previews and the flat export. Pine is drawn by each of those. */
import { BOTTOM_Y, TOP_Y, GLOBE, HOUSE, SNOWBALLS, STEPS, TOWER, yAt } from './layout';
import type { Silhouette } from './archetypes';
import type { TreeStyle } from '../types';

export interface FlatShape { d: string; fill: 'body' | 'accent' | 'trim' | 'metal' | 'leaf' | 'glass' | 'glow' }

export const flatTones = (body: string, accent: string): Record<FlatShape['fill'], string> =>
  ({ body, accent, trim: '#fff4ea', metal: '#8a6a52', leaf: '#2f7d55', glass: 'rgba(170,205,240,0.3)', glow: '#ffcf7a' });

/** Whether the shared red pot is drawn under it; the newer shapes stand on their own. */
export const hasPot = (s: Silhouette) => !['snowman', 'snow_globe', 'gingerbread_house', 'sakura_lantern', 'gift_tower', 'blossom_tet'].includes(s);

const PINES: readonly TreeStyle[] = ['pine', 'frosted', 'wood', 'slim', 'tiered'];
export const isPine = (s: Silhouette): s is TreeStyle => (PINES as readonly string[]).includes(s);

type Map2D = (v: number) => number;

/** SVG path data (also valid for canvas Path2D), with `px`/`py` mapping tree units to the drawing. */
export function flatShapes(silhouette: Exclude<Silhouette, TreeStyle>, px: Map2D, py: Map2D): FlatShape[] {
  const out: FlatShape[] = [];
  const poly = (fill: FlatShape['fill'], points: [number, number][]) =>
    out.push({ fill, d: `M${points.map(([x, y]) => `${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join('L')}Z` });
  const box = (fill: FlatShape['fill'], w: number, y0: number, y1: number) => poly(fill, [[-w, y0], [w, y0], [w, y1], [-w, y1]]);
  const oval = (fill: FlatShape['fill'], x: number, y: number, rx: number, ry: number, n = 20) =>
    poly(fill, Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 2 * Math.PI) * rx, y + Math.sin((i / n) * 2 * Math.PI) * ry]));

  if (silhouette === 'pastry_cake') {
    STEPS.pastry_cake.forEach((r, i, all) => {
      const y0 = yAt(i / all.length), y1 = yAt((i + 1) / all.length);
      box('body', r, y0, y1 - 0.14);
      box('trim', r + 0.05, y1 - 0.2, y1);
      for (let x = -r + 0.12; x < r; x += 0.3) oval('trim', x, y1 - 0.22, 0.09, 0.14, 10);
      box('accent', r, y0 + 0.28, y0 + 0.38);
    });
  } else if (silhouette === 'mechanical_gear') {
    box('metal', 0.14, BOTTOM_Y, TOP_Y);
    STEPS.mechanical_gear.forEach((r, i, all) => {
      const y = yAt((i + 0.5) / all.length);
      box('body', r - 0.12, y - 0.24, y + 0.24);
      const teeth = 3 + Math.round(r * 4);
      for (let k = 0; k < teeth; k++) {
        const x = -r + (2 * r * (k + 0.5)) / teeth;
        box2(x, 0.55 * (r / teeth), y - 0.34, y + 0.34, 'body');
      }
      for (let k = -2; k <= 2; k++) oval('accent', (k * r) / 2.8, y, 0.06, 0.06, 8);
    });
  } else if (silhouette === 'candy_spiral') {
    const half = (y: number) => 1.55 * (1 - (y - BOTTOM_Y) / (TOP_Y - BOTTOM_Y)) + 0.05;
    poly('body', [[-half(BOTTOM_Y), BOTTOM_Y], [half(BOTTOM_Y), BOTTOM_Y], [0, TOP_Y]]);
    for (let y = BOTTOM_Y; y < TOP_Y - 0.75; y += 0.66) {
      poly('trim', [[-half(y), y], [half(y + 0.4), y + 0.4], [half(y + 0.62), y + 0.62], [-half(y + 0.22), y + 0.22]]);
    }
  } else if (silhouette === 'minimal_bonsai') {
    poly('metal', [[-0.16, BOTTOM_Y - 0.1], [0.16, BOTTOM_Y - 0.1], [-0.2, 2.3], [0.32, 3.4], [0.05, 4.4], [-0.1, 4.4], [0.1, 3.4], [-0.44, 2.3]]);
    for (const [h, r] of [[0.2, 1.5], [0.53, 1.15], [0.86, 0.75]]) {
      oval('body', 0, yAt(h), r, 0.34);
      oval('body', -r * 0.4, yAt(h) + 0.2, r * 0.45, 0.28);
      oval('body', r * 0.35, yAt(h) + 0.16, r * 0.5, 0.26);
    }
  } else if (silhouette === 'snowman') {
    for (const s of [-1, 1]) poly('metal', [[s * 0.8, 2.85], [s * 1.55, 3.45], [s * 1.5, 3.55], [s * 0.75, 3]]);
    for (const [y, r] of SNOWBALLS) oval('body', 0, y, r, r, 32);
    box('accent', 0.55, 3.34, 3.56);
    poly('accent', [[0.1, 3.4], [0.45, 3.4], [0.55, 2.6], [0.25, 2.55]]);
    for (const x of [-0.2, 0.2]) oval('metal', x, 4.12, 0.06, 0.06, 8);
    poly('accent', [[-0.02, 3.98], [0.42, 3.86], [0, 3.82]]);
    for (const y of [2.55, 2.9, 1.75]) oval('metal', 0, y, 0.08, 0.08, 8);
    box('metal', 0.62, 4.42, 4.52);
    box('metal', 0.38, 4.5, 4.95);
  } else if (silhouette === 'snow_globe') {
    oval('glass', 0, GLOBE.y, GLOBE.r, GLOBE.r, 40);
    oval('trim', 0, GLOBE.base + 0.12, 1.15, 0.24);
    for (let i = 0; i < 3; i++) poly('leaf', [[-1 + i * 0.1, 1.6 + i * 0.55], [-0.1 - i * 0.1, 1.6 + i * 0.55], [-0.55, 2.55 + i * 0.55]]);
    poly('metal', [[0.15, 1.55], [0.95, 1.55], [0.95, 2.25], [0.15, 2.25]]);
    poly('accent', [[0.02, 2.2], [1.08, 2.2], [0.55, 2.8]]);
    poly('glow', [[0.42, 1.55], [0.68, 1.55], [0.68, 1.95], [0.42, 1.95]]);
    for (let i = 0; i < 16; i++) oval('trim', Math.sin(i * 2.4) * 1.3, 2.3 + (i / 16) * 2, 0.04, 0.04, 6);
    poly('body', [[-1.6, 0], [1.6, 0], [1.38, GLOBE.base], [-1.38, GLOBE.base]]);
    box('accent', 1.45, GLOBE.base - 0.16, GLOBE.base);
  } else if (silhouette === 'gingerbread_house') {
    const { wallX, eaveX, eave, ridge } = HOUSE;
    poly('metal', [[0.55, 3], [0.95, 3], [0.95, 4.5], [0.55, 4.5]]);
    poly('body', [[-wallX, 0], [wallX, 0], [wallX, eave], [0, ridge - 0.15], [-wallX, eave]]);
    poly('trim', [[-eaveX - 0.1, eave - 0.1], [0, ridge + 0.05], [eaveX + 0.1, eave - 0.1], [eaveX - 0.15, eave - 0.2], [0, ridge - 0.35], [-eaveX + 0.15, eave - 0.2]]);
    box('accent', 0.32, 0, 1.15);
    oval('accent', 0, 1.15, 0.32, 0.32);
    for (const x of [-0.7, 0.7]) poly('glow', [[x - 0.25, 1.15], [x + 0.25, 1.15], [x + 0.25, 1.7], [x - 0.25, 1.7]]);
    oval('glow', 0, 3.05, 0.3, 0.3);
    for (let x = -1; x <= 1; x += 0.25) oval('trim', x, eave - 0.2, 0.1, 0.14, 10);
  } else if (silhouette === 'sakura_lantern' || silhouette === 'blossom_tet') {
    const tet = silhouette === 'blossom_tet';
    poly('metal', [[-0.3, 0], [0.3, 0], [-0.15, 1.4], [0.22, 2.6], [0.08, 4.2], [-0.1, 4.2], [-0.02, 2.6], [-0.42, 1.4]]);
    for (const [x, y, r] of [[-0.85, 2.7, 0.62], [0.8, 2.85, 0.68], [0, 3.35, 0.8], [-0.6, 3.75, 0.56], [0.55, 3.9, 0.58], [0, 4.5, 0.46]]) oval('body', x, y, r, r * 0.8);
    for (let i = 0; i < 22; i++) oval(tet ? 'glow' : 'trim', Math.sin(i * 2.4) * 1.1 * (1 - i / 34), 2.5 + (i / 22) * 2.2, tet ? 0.09 : 0.06, tet ? 0.09 : 0.06, tet ? 5 : 8);
    for (const [x, y] of [[-1.15, 1.75], [0.95, 1.9], [-0.4, 2]]) {
      box2(x, 0.012, y, y + 0.7, 'metal');
      oval('accent', x, y, 0.2, 0.25);
      oval('glow', x, y, 0.1, 0.16);
    }
    // the glazed pot of a Tết tree
    if (tet) {
      poly('accent', [[-0.5, 0], [0.5, 0], [0.66, 0.55], [-0.66, 0.55]]);
      box('glow', 0.64, 0.42, 0.52);
    }
  } else if (silhouette === 'gift_tower') {
    TOWER.forEach((b, i) => {
      const fill = i % 2 ? 'accent' : 'body';
      box2(b.x, b.half, b.y, b.y + b.height, fill);
      box2(b.x, b.half * 0.14, b.y, b.y + b.height, 'trim');
      box2(b.x, b.half + 0.08, b.y + b.height - 0.18, b.y + b.height, fill);
    });
    for (const s of [-1, 1]) oval('trim', 0.05 + s * 0.28, 4.48, 0.28, 0.17);
    oval('accent', 0.05, 4.45, 0.13, 0.13);
  } else {
    const spire = (x: number, lean: number, w: number, top: number, fill: FlatShape['fill']) =>
      poly(fill, [[x - w, BOTTOM_Y], [x + w, BOTTOM_Y], [x + lean + w, top - 0.45], [x + lean, top], [x + lean - w, top - 0.45]]);
    spire(-0.8, -0.55, 0.24, 2.7, 'accent');
    spire(0.8, 0.55, 0.24, 2.9, 'accent');
    spire(-0.45, -0.25, 0.26, 3.8, 'body');
    spire(0.45, 0.25, 0.26, 3.6, 'body');
    spire(0, 0, 0.36, TOP_Y, 'body');
    spire(-0.12, 0, 0.1, TOP_Y - 0.5, 'trim');
  }
  return out;

  /** A box away from the middle. */
  function box2(x: number, w: number, y0: number, y1: number, fill: FlatShape['fill']) {
    poly(fill, [[x - w, y0], [x + w, y0], [x + w, y1], [x - w, y1]]);
  }
}
