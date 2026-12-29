/**
 * The cat's coat: a soft tabby pattern painted onto vertices, and thousands of fine curved strands.
 * No textures; the outermost strands are see-through, which keeps the outline soft.
 */
import * as THREE from 'three';

const hex = (c: string) => new THREE.Color(c);
export const COAT = {
  base: hex('#645747'),
  dark: hex('#17120e'),
  ash: hex('#8d8478'),
  tan: hex('#a87b4f'),
  cream: hex('#e6dccb'),
  /** The blaze up the nose. */
  rust: hex('#b4672f'),
};

/** `n` is a direction from the middle of a part: x to the side, y up, z forwards. */
export type Paint = (n: THREE.Vector3, out: THREE.Color) => THREE.Color;
/** Where the skin is, in that direction. */
export type Shape = (n: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3;

const smooth = THREE.MathUtils.smoothstep;
/** Soft unevenness, the same every time. */
const wave = (p: THREE.Vector3) => Math.sin(p.x * 7.3 + p.z * 3.1) * Math.sin(p.y * 6.1 - p.z * 4.7);
const noise = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
/** Gray-brown shading into ash, under dark markings: `band` runs from 0 (between) to 1 (on a stripe). */
const tabby = (p: THREE.Vector3, out: THREE.Color, band: number) =>
  out.copy(COAT.base).lerp(COAT.ash, smooth(wave(p), -0.2, 0.8) * 0.7).lerp(COAT.dark, band);
const stripe = (v: number) => smooth(Math.sin(v), -0.45, 0.35);
/** 1 at `at`, fading to 0 about `size` away. */
const spot = (p: THREE.Vector3, x: number, y: number, z: number, size: number) =>
  Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / (size * size));

export const paintBody: Paint = (p, out) => {
  // broken bars down the flanks from a dark line along the back
  const bars = stripe(p.z * 13 + Math.sin(p.y * 5) * 1.4 + wave(p) * 1.5);
  const spine = smooth(p.y, 0.55, 0.95) * (1 - smooth(Math.abs(p.x), 0.05, 0.35));
  tabby(p, out, Math.max(bars * smooth(p.y, -0.5, 0.2), spine));
  const front = p.z - p.y * 0.6;
  out.lerp(COAT.tan, 0.35 * smooth(front, 0.5, 1));
  out.lerp(COAT.cream, Math.max(smooth(front, 0.95, 1.3), smooth(-p.y, 0.6, 0.95) * 0.7));
  return out;
};

/** The body itself: the chest bars carry on below the collar, level when it is raised to sit. Not on hips or tail. */
export const paintTrunk: Paint = (p, out) => {
  paintBody(p, out);
  const bars = smooth(Math.sin((p.y * 0.73 + p.z * 0.68) * 13 - p.x * p.x * 5 + wave(p) * 0.6), 0, 0.75);
  return out.lerp(COAT.dark, 0.9 * bars * smooth(p.z - p.y * 0.6, 0.5, 0.95) * (1 - smooth(Math.abs(p.x), 0.5, 0.75)));
};

/** `p` mirrored onto one side, so a marking need only be said once. */
const mirrored = new THREE.Vector3();
const white = new THREE.Color();
export const paintHead: Paint = (p, out) => {
  const m = mirrored.set(Math.abs(p.x), p.y, p.z);
  // the M on the forehead: two uprights either side and a V between them
  const up = smooth(p.y, 0.26, 0.42) * smooth(p.z, 0.1, 0.5);
  const vee = Math.exp(-(((m.x - (p.y - 0.36) * 0.5) / 0.075) ** 2));
  const post = Math.exp(-(((m.x - 0.3 - wave(p) * 0.02) / 0.085) ** 2));
  const crown = stripe(p.x * 17 + 1.6) * smooth(p.y, 0.6, 0.85);
  // lines back from the outer eye and across the cheek
  const liner = Math.exp(-(((p.y - 0.1 + (m.x - 0.55) * 0.35) / 0.085) ** 2)) * smooth(m.x, 0.55, 0.7);
  const cheek = Math.exp(-(((p.y + 0.2 + (m.x - 0.55) * 0.5) / 0.095) ** 2)) * smooth(m.x, 0.5, 0.7);
  tabby(p, out, Math.min(1, Math.max(up * Math.max(vee, post), crown, liner, cheek * 0.8)));
  // a little tan low on the cheeks only: the face is mostly brown and gray
  out.lerp(COAT.tan, 0.5 * spot(m, 0.6, -0.28, 0.72, 0.28) * (1 - 0.7 * Math.max(liner, cheek)));
  // the rusty blaze: up the bridge of the nose and on between the brows, a little to one side
  const bridge = Math.exp(-(((p.x - 0.015 - 0.05 * Math.max(0, p.y)) / (0.085 + 0.03 * wave(p))) ** 2));
  out.lerp(COAT.rust, 0.95 * bridge * smooth(p.y, -0.24, -0.1) * (1 - smooth(p.y, 0.34, 0.6)) * smooth(p.z, 0.4, 0.75));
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
  tabby(p, out, stripe(p.x * 11 + p.y * 6 + wave(p) * 2) * 0.75);
  // tawny patches, broken up, not one even bib
  out.lerp(COAT.tan, 0.75 * smooth(front, 0.2, 0.7) * smooth(Math.sin(p.x * 9 - p.y * 8 + 1) + wave(p), -0.4, 0.7));
  const bib = smooth(p.z, 0.35, 0.85) * (1 - smooth(Math.abs(p.x), 0.15, 0.6)) * smooth(p.y, 0.2, 0.7);
  out.lerp(COAT.cream, bib);
  // necklaces of dark bars across the chest, broken and soft-edged, leaving the throat pale
  const bars = smooth(Math.sin(p.y * 7.4 - p.x * p.x * 5 + wave(p) * 0.5 + 0.1), 0.15, 0.75);
  return out.lerp(COAT.dark, 0.97 * bars * smooth(front, 0, 0.45) * (1 - smooth(p.y, 0.45, 0.7)));
};

export function geometry(position: number[], normal: number[], color: number[], size: number, flex: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, size));
  geo.setAttribute('flex', new THREE.Float32BufferAttribute(flex, 1));
  return geo;
}

/** A ball pushed into a shape and painted: the skin under the fur. */
export function skin(shape: Shape, paint: Paint, detail = 16) {
  const geo = new THREE.SphereGeometry(1, detail * 2, detail);
  const at = geo.getAttribute('position'), n = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  const color: number[] = [];
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(at, i).normalize();
    shape(n, p);
    at.setXYZ(i, p.x, p.y, p.z);
    paint(n, c);
    color.push(c.r, c.g, c.b);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('flex', new THREE.Float32BufferAttribute(new Float32Array(at.count), 1));
  return geo;
}

export interface Strands {
  count: number;
  shape: Shape;
  paint: Paint;
  /** 0 leaves the spot bare. */
  length: (n: THREE.Vector3) => number;
  width: number;
  /** Which way the fur grows there; only its run along the skin counts. */
  flow: (n: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3;
  /** How far it stands off the skin, and how far the tip hangs. */
  lift?: number;
  droop?: number;
  /** The see-through outer layer. */
  soft?: boolean;
  /** How far the stray hairs reach past the rest, as a multiple; one in eight strays. */
  stray?: number;
  /** Colours a hair along its length, for marks that run across the fur. Says which way a point lies. */
  where?: (at: THREE.Vector3, out: THREE.Vector3, root: THREE.Vector3) => THREE.Vector3;
  seed?: number;
}

/** Tapered, bent ribbons spread evenly over a shape, all in one mesh. */
export function strandGeometry({ count, shape, paint, length, width, flow, lift = 0.35, droop = 0.25, soft = false, seed = 0, stray = 1, where }: Strands) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], flex: number[] = [];
  const n = new THREE.Vector3(), p = new THREE.Vector3(), lie = new THREE.Vector3(), across = new THREE.Vector3();
  const mid = new THREE.Vector3(), tip = new THREE.Vector3(), v = new THREE.Vector3();
  const root = new THREE.Color(), half = new THREE.Color(), end = new THREE.Color();
  const alpha = soft ? [0.75, 0.5, 0] : [1, 1, 1];
  const put = (at: THREE.Vector3, side: number, c: THREE.Color, step: number) => {
    v.copy(at).addScaledVector(across, side);
    position.push(v.x, v.y, v.z);
    normal.push(n.x, n.y, n.z);
    color.push(c.r, c.g, c.b);
    if (soft) color.push(alpha[step]);
    flex.push(step / 2);
  };
  for (let i = 0; i < count; i++) {
    // a golden spiral, jostled so no rows show
    const a = noise(i + seed), b = noise(i + seed + 0.37);
    const y = THREE.MathUtils.clamp(1 - (2 * (i + a)) / count, -1, 1), ring = Math.sqrt(1 - y * y), turn = i * 2.39996 + seed;
    n.set(Math.cos(turn) * ring, y, Math.sin(turn) * ring);
    const loose = noise(i + seed + 0.71) < 0.125;
    const long = length(n) * (0.7 + b * 0.6) * (loose ? stray : 1);
    if (long <= 0) continue;
    shape(n, p);
    flow(n, lie);
    lie.addScaledVector(n, -lie.dot(n)).normalize().addScaledVector(n, lift * (0.6 + a * 0.8)).normalize();
    // strays wander off the lie of the coat, and are finer
    if (loose && stray > 1) lie.x += (a - 0.5) * 0.8, lie.y += (b - 0.5) * 0.8, lie.normalize();
    across.crossVectors(n, lie).normalize().multiplyScalar((width / 2) * (loose && stray > 1 ? 0.7 : 1));
    mid.copy(p).addScaledVector(lie, long * 0.55);
    tip.copy(p).addScaledVector(lie, long);
    tip.y -= long * droop;
    paint(n, root);
    // strand to strand a little lighter or darker, and paler towards the tip
    root.multiplyScalar(0.78 + a * 0.44);
    half.copy(root);
    end.copy(root);
    if (where) {
      paint(where(mid, v, n), half).multiplyScalar(0.78 + a * 0.44);
      paint(where(tip, v, n), end).multiplyScalar(0.78 + a * 0.44);
    }
    half.lerp(COAT.cream, 0.02);
    end.lerp(COAT.cream, soft ? 0.14 : 0.06);
    put(p, 1, root, 0); put(p, -1, root, 0); put(mid, 0.6, half, 1);
    put(p, -1, root, 0); put(mid, -0.6, half, 1); put(mid, 0.6, half, 1);
    put(mid, 0.6, half, 1); put(mid, -0.6, half, 1); put(tip, 0, end, 2);
  }
  return geometry(position, normal, color, soft ? 4 : 3, flex);
}

/** The coat's materials, with a warm glow round the edge and a slow stir in the tips. */
export function furMaterial() {
  const rim = { value: new THREE.Color() };
  const time = { value: 0 };
  const make = (soft: boolean) => {
    const mat = new THREE.MeshStandardMaterial({
      // cooled a little: the scene's lamps are warm, and would turn a gray-brown cat ginger
      color: '#c6dcec', vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, transparent: soft, depthWrite: !soft,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRim = rim;
      shader.uniforms.uTime = time;
      shader.vertexShader = `uniform float uTime;\nattribute float flex;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float stir = sin(uTime * 1.6 + position.y * 23.0 + position.x * 17.0 + position.z * 11.0);
        transformed.xy += vec2(stir, stir * 0.5) * flex * 0.0035;`,
      );
      shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`
        // both faces of a strand are lit as the skin it grows from
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal);')
        .replace(
          '#include <emissivemap_fragment>',
          // tinted by the coat, so dark stripes stay dark and pale fur never burns out
          `#include <emissivemap_fragment>
          float edge = pow(1.0 - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))), 2.0);
          totalEmissiveRadiance += diffuseColor.rgb * 0.09 + uRim * edge * (0.3 + diffuseColor.rgb * 1.6);`,
        );
    };
    mat.customProgramCacheKey = () => (soft ? 'cat-fur-soft' : 'cat-fur');
    return mat;
  };
  return { mat: make(false), soft: make(true), rim: rim.value, time };
}
