/**
 * Fur for the pets: thousands of fine curved strands on a painted skin. No textures; the outermost strands
 * are see-through, which keeps the outline soft.
 */
import * as THREE from 'three';

/** `n` is a direction from the middle of a part: x to the side, y up, z forwards. */
export type Paint = (n: THREE.Vector3, out: THREE.Color) => THREE.Color;
/** Where the skin is, in that direction. */
export type Shape = (n: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3;

const noise = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
const PALE = new THREE.Color('#e6dccb');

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
  /** What the tips fade towards. */
  pale?: THREE.Color;
}

/** Tapered, bent ribbons spread evenly over a shape, all in one mesh. */
export function strandGeometry({ count, shape, paint, length, width, flow, lift = 0.35, droop = 0.25, soft = false, seed = 0, stray = 1, where, pale = PALE }: Strands) {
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
    half.lerp(pale, 0.02);
    end.lerp(pale, soft ? 0.14 : 0.06);
    put(p, 1, root, 0); put(p, -1, root, 0); put(mid, 0.6, half, 1);
    put(p, -1, root, 0); put(mid, -0.6, half, 1); put(mid, 0.6, half, 1);
    put(mid, 0.6, half, 1); put(mid, -0.6, half, 1); put(tip, 0, end, 2);
  }
  return geometry(position, normal, color, soft ? 4 : 3, flex);
}

/** The coat's materials, with a warm glow round the edge and a slow stir in the tips. */
/** `tint` cools a coat, which the scene's warm lamps would otherwise turn ginger. */
export function furMaterial(tint = '#c6dcec') {
  const rim = { value: new THREE.Color() };
  const time = { value: 0 };
  const make = (soft: boolean) => {
    const mat = new THREE.MeshStandardMaterial({
      color: tint, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, transparent: soft, depthWrite: !soft,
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
