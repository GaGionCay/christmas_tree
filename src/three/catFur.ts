/**
 * The cat's coat: a tabby pattern painted onto vertices, and tufts of long fur.
 * No textures and no see-through cards, so it costs a phone little.
 */
import * as THREE from 'three';

const hex = (c: string) => new THREE.Color(c);
export const COAT = {
  brown: hex('#776253'),
  charcoal: hex('#28231f'),
  taupe: hex('#9c968d'),
  cream: hex('#e6d8bf'),
  amber: hex('#b4834f'),
};

/** `p` is a direction from the middle of a part: x to the side, y up, z forwards. */
export type Paint = (p: THREE.Vector3, out: THREE.Color) => THREE.Color;

const smooth = THREE.MathUtils.smoothstep;
/** Soft unevenness, the same every time. */
const wave = (p: THREE.Vector3) => Math.sin(p.x * 7.3 + p.z * 3.1) * Math.sin(p.y * 6.1 - p.z * 4.7);
/** Warm brown over ash-taupe, under dark bands: `band` runs from 0 (between) to 1 (on a stripe). */
const tabby = (p: THREE.Vector3, out: THREE.Color, band: number) =>
  out.copy(COAT.brown).lerp(COAT.taupe, smooth(wave(p), -0.3, 0.7)).lerp(COAT.charcoal, band * 0.9);
const stripe = (v: number) => smooth(Math.sin(v), -0.2, 0.55);

export const paintBody: Paint = (p, out) => {
  // mackerel: narrow broken bars down the flanks from a dark line along the back
  const bars = stripe(p.z * 15 + Math.sin(p.y * 5) * 1.3 + wave(p));
  const spine = smooth(p.y, 0.6, 0.95) * (1 - smooth(Math.abs(p.x), 0.08, 0.3));
  tabby(p, out, Math.max(bars * smooth(p.y, -0.45, 0.1), spine));
  const bib = smooth(p.z - p.y * 0.6, 0.7, 1.1);
  return out.lerp(COAT.cream, Math.max(bib, smooth(-p.y, 0.45, 0.8)));
};

export const paintHead: Paint = (p, out) => {
  const side = Math.abs(p.x);
  // the M on the forehead, and two lines back across each cheek
  const brow = stripe(p.x * 17 + 1.6) * smooth(p.y, 0.3, 0.6);
  const cheek = stripe(p.y * 17 + side * 3) * smooth(side, 0.55, 0.8);
  tabby(p, out, Math.max(brow, cheek));
  out.lerp(COAT.amber, 0.5 * smooth(p.z, 0.5, 0.9) * (1 - smooth(Math.abs(p.y + 0.05), 0.1, 0.4)));
  // pale round the eyes, ivory muzzle and chin
  const spectacles = 1 - smooth(Math.hypot(side - 0.4, p.y - 0.13), 0.24, 0.36);
  out.lerp(COAT.cream, 0.55 * spectacles * smooth(p.z, 0.5, 0.8));
  return out.lerp(COAT.cream, smooth(p.z, 0.45, 0.8) * smooth(-p.y, 0.12, 0.4));
};

/** The collar: ivory in front, going tabby towards the shoulders. */
export const paintRuff: Paint = (p, out) =>
  tabby(p, out, stripe(p.x * 13 + p.y * 7) * 0.6).lerp(COAT.cream, smooth(p.z - Math.abs(p.x) * 0.35, -0.15, 0.55));

const lit = new THREE.Color();
function finish(position: number[], normal: number[], color: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

/** Paints any shape about its own middle. */
export function painted<G extends THREE.BufferGeometry>(geo: G, paint: Paint): G {
  const at = geo.getAttribute('position'), p = new THREE.Vector3();
  const color: number[] = [];
  for (let i = 0; i < at.count; i++) {
    paint(p.fromBufferAttribute(at, i).normalize(), lit);
    color.push(lit.r, lit.g, lit.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

export interface Tufts {
  count: number;
  radius: number;
  length: number;
  width: number;
  paint: Paint;
  /** Which way the fur lies; its length against the outward direction says how flat. */
  sweep?: [number, number, number];
  /** Leave bare (the face) or gather (a collar). */
  keep?: (p: THREE.Vector3) => boolean;
}

/** Tapered blades spread evenly over a ball, all in one mesh, each drawn from both sides. */
export function tuftGeometry({ count, radius, length, width, paint, sweep = [0, -0.25, -0.7], keep }: Tufts) {
  const position: number[] = [], normal: number[] = [], color: number[] = [];
  const n = new THREE.Vector3(), lie = new THREE.Vector3(), across = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), tip = new THREE.Vector3();
  const root = new THREE.Color(), end = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // a golden spiral, jostled a little so no rows show
    const y = 1 - (2 * (i + 0.5)) / count, ring = Math.sqrt(1 - y * y), turn = i * 2.39996;
    const jitter = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    n.set(Math.cos(turn) * ring, y, Math.sin(turn) * ring);
    if (keep && !keep(n)) continue;
    lie.set(...sweep).addScaledVector(n, 0.8).normalize();
    across.crossVectors(n, lie).normalize().multiplyScalar(width / 2);
    a.copy(n).multiplyScalar(radius * 0.96).add(across);
    b.copy(n).multiplyScalar(radius * 0.96).sub(across);
    tip.copy(n).multiplyScalar(radius).addScaledVector(lie, length * (0.65 + jitter * 0.7));
    paint(n, root);
    end.copy(root).lerp(COAT.cream, 0.05 + jitter * 0.12);
    // the second winding is the other face: lit like the first, not black
    for (const [v, c] of [[a, root], [b, root], [tip, end], [b, root], [a, root], [tip, end]] as const) {
      position.push(v.x, v.y, v.z);
      normal.push(n.x, n.y, n.z);
      color.push(c.r, c.g, c.b);
    }
  }
  return finish(position, normal, color);
}

/** The coat's material, with a warm glow round its edge whose colour follows the season. */
export function furMaterial() {
  const rim = { value: new THREE.Color() };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rim;
    shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      // tinted by the coat, so dark stripes stay dark and pale fur never burns out
      `#include <emissivemap_fragment>
      float edge = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.5);
      totalEmissiveRadiance += diffuseColor.rgb * 0.07 + uRim * edge * (0.25 + diffuseColor.rgb);`,
    );
  };
  return { mat, rim: rim.value };
}
