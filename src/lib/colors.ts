/** Colour presets and the maths that turns one chosen colour into the shades a tree needs. Plain TS, no three.js. */
import type { LightColor, Palette, Tree, TreeStyle } from '../types';
import { ARCHETYPES } from './archetypes';

export const PALETTES: Record<Palette, string[]> = {
  classic: ['#c8102e', '#d4a017', '#1f7a4d', '#e8e8e8'],
  champagne: ['#f3d9a4', '#d9b07c', '#fff3dc', '#b9875a'],
  pastel: ['#f7a8c4', '#a8d8f7', '#c9b6f2', '#ffe3a8'],
  frost: ['#bfe6ff', '#ffffff', '#7fb5e8', '#c8d6ea'],
  amber: ['#e8912d', '#b5561f', '#f4c56a', '#7a3e1d'],
  rose: ['#e0a899', '#1fb5a8', '#f6d5c8', '#b76e79'],
};
export const LIGHTS: Record<LightColor, string[]> = {
  warm: ['#ffc56b', '#ffdd9e'],
  multi: ['#ff5a5a', '#5aff8c', '#5aa8ff', '#ffd45a', '#d97bff'],
  ice: ['#8fd4ff', '#e6f6ff'],
  rose: ['#ff8fb3', '#ffd1df'],
  amber: ['#ff9d2e', '#ffc46b'],
  tealrose: ['#3fe0d0', '#ffb3a0'],
};
/** One-click foliage tones. An empty value is the silhouette's own green. */
export const FOLIAGE_PRESETS = ['', '#2f7d74', '#8fb8d8', '#b0586f', '#5b4a9e', '#a8842c'];

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** h in degrees, s and l in 0..1. */
export function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Moves along the hue wheel; a near-grey, black or white colour is given enough colour for the move to show. */
export function withHue(hex: string, hue: number): string {
  const [, s, l] = hexToHsl(hex);
  return hslToHex(hue, s < 0.2 ? 0.65 : s, l < 0.15 || l > 0.85 ? 0.55 : l);
}

const shade = (hex: string, dh: number, dl: number, ds = 0) => {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + dh, Math.min(1, Math.max(0, s + ds)), Math.min(0.95, Math.max(0.05, l + dl)));
};

type Look = Pick<Tree, 'style' | 'palette' | 'lights' | 'colors'>;

/** Needle shades. Frosted trees keep their two snow tones at the end. */
export function foliageShades(style: TreeStyle, custom?: string): string[] {
  const snow = ['#cfe4f2', '#ffffff'];
  if (custom) {
    const own = [shade(custom, 0, -0.07), custom, shade(custom, 8, 0.06), shade(custom, -8, -0.12)];
    return style === 'frosted' ? [own[0], own[2], ...snow] : own;
  }
  return style === 'frosted' ? ['#2f6b62', '#4d8a86', ...snow] : ['#0f5132', '#146c43', '#1b7f4f', '#0b3d2a'];
}
/** A single tone for the flat drawings. */
export const foliageColor = (t: Pick<Tree, 'style' | 'colors'> & Partial<Pick<Tree, 'archetype'>>) =>
  t.colors?.foliage ?? (t.archetype && t.archetype !== 'classic_pine' ? ARCHETYPES[t.archetype].colors.foliage
    : t.style === 'wood' ? '#b98a5e' : t.style === 'frosted' ? '#4d8a86' : '#146c43');

export const lightColors = (t: Look): string[] =>
  t.colors?.lights ? [t.colors.lights, shade(t.colors.lights, 6, 0.18)] : LIGHTS[t.lights];

export const ornamentColors = (t: Look): string[] => {
  const c = t.colors?.ornaments;
  return c ? [c, shade(c, 28, 0.08), shade(c, -4, 0.32, -0.15), shade(c, -24, -0.14)] : PALETTES[t.palette];
};
