/**
 * The cat's coat: a soft tabby pattern painted onto vertices.
 */
import * as THREE from 'three';
import type { Paint } from './petFur';

export * from './petFur';

const hex = (c: string) => new THREE.Color(c);
export const COAT = {
  // a cool gray-brown: the scene's lamps are warm, so it is mixed cooler than it is meant to look
  base: hex('#7d766d'),
  dark: hex('#221d19'),
  ash: hex('#bdbbb4'),
  tan: hex('#ab8a63'),
  cream: hex('#d9ccb2'),
  /** The blaze up the nose. */
  rust: hex('#a97f55'),
};


const smooth = THREE.MathUtils.smoothstep;
/** Soft unevenness, the same every time. */
const wave = (p: THREE.Vector3) => Math.sin(p.x * 7.3 + p.z * 3.1) * Math.sin(p.y * 6.1 - p.z * 4.7);
/** Gray-brown shading into ash, under dark markings: `band` runs from 0 (between) to 1 (on a stripe). */
const tabby = (p: THREE.Vector3, out: THREE.Color, band: number) =>
  out.copy(COAT.base).lerp(COAT.ash, Math.min(1, smooth(wave(p), -0.2, 0.8) * 0.65 + ticking(p) * 0.6)).lerp(COAT.dark, band);
/** Silver tips scattered hair by hair through the coat. */
const ticking = (p: THREE.Vector3) => smooth(Math.sin(p.x * 53 + p.y * 17) * Math.sin(p.y * 47 - p.z * 59), 0.1, 0.7);
/** Thin dark lines with more of the pale coat between them. */
const stripe = (v: number) => smooth(Math.sin(v), 0, 0.6);
/** 1 at `at`, fading to 0 about `size` away. */
const spot = (p: THREE.Vector3, x: number, y: number, z: number, size: number) =>
  Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / (size * size));

export const paintBody: Paint = (p, out) => {
  // broken bars down the flanks from a dark line along the back
  const bars = stripe(p.z * 22 + Math.sin(p.y * 5) * 2 + wave(p) * 1.5);
  const spine = smooth(p.y, 0.55, 0.95) * (1 - smooth(Math.abs(p.x), 0.05, 0.35));
  tabby(p, out, Math.max(bars * smooth(p.y, -0.5, 0.2), spine));
  out.lerp(COAT.ash, 0.55 * smooth(Math.abs(p.x), 0.45, 0.95) * (1 - bars) * (1 - spine));
  const front = p.z - p.y * 0.6;
  out.lerp(COAT.tan, 0.35 * smooth(front, 0.5, 1));
  out.lerp(COAT.cream, Math.max(smooth(front, 0.95, 1.3), smooth(-p.y, 0.6, 0.95) * 0.7));
  return out;
};

/** The body itself: the chest bars carry on below the collar, level when it is raised to sit. Not on hips or tail. */
export const paintTrunk: Paint = (p, out) => {
  paintBody(p, out);
  const bars = smooth(Math.sin((p.y * 0.73 + p.z * 0.68) * 21 - p.x * p.x * 8 + wave(p) * 0.8), 0.15, 0.8);
  return out.lerp(COAT.dark, 0.9 * bars * smooth(p.z - p.y * 0.6, 0.5, 0.95) * (1 - smooth(Math.abs(p.x), 0.5, 0.75)));
};

/** `p` mirrored onto one side, so a marking need only be said once. */
const mirrored = new THREE.Vector3();
const white = new THREE.Color();
export const paintHead: Paint = (p, out) => {
  const m = mirrored.set(Math.abs(p.x), p.y, p.z);
  // the M on the forehead: two uprights either side and a V between them
  const up = smooth(p.y, 0.26, 0.42) * smooth(p.z, 0.1, 0.5);
  const vee = Math.exp(-(((m.x - (p.y - 0.36) * 0.5) / 0.055) ** 2));
  const post = Math.exp(-(((m.x - 0.3 - wave(p) * 0.02) / 0.055) ** 2));
  // finer lines running back beside the M
  const fine = Math.max(Math.exp(-(((m.x - 0.15 - wave(p) * 0.03) / 0.03) ** 2)), Math.exp(-(((m.x - 0.47 - wave(p) * 0.03) / 0.035) ** 2))) * smooth(p.y, 0.45, 0.6);
  const crown = stripe(p.x * 28 + 1.6) * smooth(p.y, 0.45, 0.75);
  // lines back from the outer eye and across the cheek
  const liner = Math.exp(-(((p.y - 0.1 + (m.x - 0.55) * 0.35) / 0.052) ** 2)) * smooth(m.x, 0.55, 0.7);
  const cheek = Math.max(Math.exp(-(((p.y + 0.2 + (m.x - 0.55) * 0.5) / 0.052) ** 2)), 0.85 * Math.exp(-(((p.y + 0.42 + (m.x - 0.55) * 0.55) / 0.045) ** 2))) * smooth(m.x, 0.5, 0.7);
  tabby(p, out, Math.min(1, Math.max(up * Math.max(vee, post, fine), crown, liner, cheek * 0.92)));
  // silver on the cheeks, between the lines
  out.lerp(COAT.ash, 0.8 * spot(m, 0.82, -0.12, 0.5, 0.33) * (1 - Math.max(liner, cheek)));
  // pale between the strokes of the M, so that it reads
  out.lerp(COAT.ash, 0.75 * up * (1 - smooth(Math.max(vee, post, fine), 0.15, 0.6)) * smooth(p.y, 0.3, 0.45) * (1 - smooth(p.y, 0.75, 0.9)));
  // a little tan low on the cheeks only: the face is mostly brown and gray
  out.lerp(COAT.tan, 0.5 * spot(m, 0.6, -0.28, 0.72, 0.28) * (1 - 0.7 * Math.max(liner, cheek)));
  // the rusty blaze: up the bridge of the nose and on between the brows, a little to one side
  const bridge = Math.exp(-(((p.x - 0.015 - 0.05 * Math.max(0, p.y)) / (0.085 + 0.03 * wave(p))) ** 2));
  out.lerp(COAT.rust, 0.85 * bridge * smooth(p.y, -0.24, -0.1) * (1 - smooth(p.y, 0.34, 0.6)) * smooth(p.z, 0.4, 0.75));
  // cream under the eyes only, with tan at the inner corners; above them the forehead's own stripes run on
  out.lerp(COAT.tan, 0.7 * spot(m, 0.25, 0.04, 0.96, 0.11));
  out.lerp(white.copy(COAT.cream).multiplyScalar(1.25), Math.min(1, 1.3 * spot(m, 0.45, -0.14, 0.88, 0.14)));
  // eyeliner round each eye, drawn out into a wing from the outer corner; then the tear line
  const fromEye = Math.hypot(m.x - 0.43, (m.y - 0.09) * 1.15, m.z - 0.9);
  const wing = Math.exp(-(((p.y - 0.07 + (m.x - 0.58) * 0.45) / 0.06) ** 2)) * smooth(m.x, 0.52, 0.62) * (1 - smooth(m.x, 0.85, 1));
  // outside the eyeball's own width, or it would not be seen; thinner below, to leave the cream there
  const reach = p.y > 0.09 ? 0.36 : 0.31;
  out.lerp(COAT.dark, Math.max(1 - smooth(fromEye, reach - 0.08, reach), 0.95 * wing));
  out.lerp(COAT.dark, 0.8 * spot(m, 0.24, -0.04, 0.97, 0.07));
  // a white muzzle and chin, brighter than the rest of the pale fur since they face away from most of the light
  const muzzle = Math.max(spot(m, 0.16, -0.43, 0.89, 0.2), spot(m, 0, -0.66, 0.75, 0.3));
  out.lerp(white.copy(COAT.cream).multiplyScalar(1.55), Math.min(1, muzzle * 2.6));
  // rows of dark freckles where the whiskers start
  const freckle = Math.max(spot(m, 0.19, -0.38, 0.9, 0.035), spot(m, 0.27, -0.43, 0.86, 0.035), spot(m, 0.2, -0.47, 0.86, 0.03));
  return out.lerp(COAT.dark, 0.6 * freckle);
};

/** The collar and chest: warm tan running to cream in front, tabby towards the shoulders. */
export const paintRuff: Paint = (p, out) => {
  const front = p.z - Math.abs(p.x) * 0.4;
  tabby(p, out, stripe(p.x * 18 + p.y * 9 + wave(p) * 2) * 0.75);
  // tawny patches, broken up, not one even bib
  out.lerp(COAT.tan, 0.5 * smooth(front, 0.2, 0.7) * smooth(Math.sin(p.x * 9 - p.y * 8 + 1) + wave(p), -0.4, 0.7));
  const bib = smooth(p.z, 0.35, 0.85) * (1 - smooth(Math.abs(p.x), 0.15, 0.6)) * smooth(p.y, 0.2, 0.7);
  out.lerp(COAT.cream, bib);
  // necklaces of dark bars across the chest, broken and soft-edged, leaving the throat pale
  const bars = smooth(Math.sin(p.y * 12 - p.x * p.x * 8 + wave(p) * 0.7 + 0.1), 0.3, 0.85);
  return out.lerp(COAT.dark, 0.97 * bars * smooth(front, 0, 0.45) * (1 - smooth(p.y, 0.45, 0.7)));
};
