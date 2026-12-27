/** Flat drawings of the non-pine archetypes, for the 2D view, previews and the flat export. Pine is drawn by each of those. */
import { BOTTOM_Y, TOP_Y, STEPS, yAt } from './layout';
import type { Silhouette } from './archetypes';
import type { TreeStyle } from '../types';

export interface FlatShape { d: string; fill: 'body' | 'accent' | 'trim' | 'metal' }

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
        box2(x, 0.55 * (r / teeth), y - 0.34, y + 0.34);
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

  function box2(x: number, w: number, y0: number, y1: number) {
    poly('body', [[x - w, y0], [x + w, y0], [x + w, y1], [x - w, y1]]);
  }
}
