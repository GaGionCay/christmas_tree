/** What both pets are built with: furry parts, ears, the heart that answers a tap. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { geometry, skin, strandGeometry, type Shape, type Strands } from './petFur';

/** The snow disc under the tree ends here; the ground beyond lies this much lower. */
export const DISC = 2.35, SNOW_Y = -0.14;
/** The height of the snow so far from the trunk. */
export const snowHeight = (r: number) => THREE.MathUtils.lerp(0, SNOW_Y, THREE.MathUtils.smoothstep(r, DISC - 0.1, DISC + 0.15));

/** An egg with the given half-widths. */
export const oval = (x: number, y: number, z: number): Shape => (n, out) => out.set(n.x * x, n.y * y, n.z * z);

export const bump = (n: THREE.Vector3, x: number, y: number, z: number, size: number) =>
  Math.exp(-((Math.abs(n.x) - x) ** 2 + (n.y - y) ** 2 + (n.z - z) ** 2) / (size * size));

/** An ear: a cupped triangle, its hollow facing forwards. */
export function earGeometry(width: number, height: number, depth: number, paint: (u: number, v: number, out: THREE.Color) => void) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], flex: number[] = [];
  const c = new THREE.Color(), COLS = 8, ROWS = 8;
  const at = (i: number, j: number) => {
    const u = (i / COLS) * 2 - 1, v = j / ROWS;
    const half = width * (1 - v ** 1.5) * (1 + 0.25 * Math.sin(v * Math.PI)) + 0.002;
    paint(u, v, c);
    position.push(u * half, v * height, depth * (u * u - 0.6) * (1 - v));
    normal.push(u * 0.5, 0.25, 1);
    color.push(c.r, c.g, c.b);
    flex.push(0);
  };
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) at(a, b);
    }
  }
  return geometry(position, normal, color, 3, flex);
}

/** Playing, a pet is seen three parts from the front: between the way it lies and a turn to the viewer. */
export const towardViewer = (along: number, angle: number) => {
  const viewer = -Math.sign(angle) * 0.7;
  return along + Math.atan2(Math.sin(viewer - along), Math.cos(viewer - along)) * 0.6;
};

export type Furry = Omit<Strands, 'soft' | 'seed'> & { detail?: number; wisps?: number };

/** `merge` sends skin and under-layer to the screen in one call. */
export function petKit(fur: THREE.Material, soft: THREE.Material, merge = false) {
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (parent: THREE.Object3D, r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(parent, new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);
  const strands = (parent: THREE.Object3D, options: Strands) => mesh(parent, strandGeometry(options), options.soft ? soft : fur);
  /** Skin, a dense under-layer, and long see-through hairs over it. */
  const furry = (parent: THREE.Object3D, o: Furry) => {
    const part = new THREE.Group();
    if (merge) mesh(part, mergeGeometries([skin(o.shape, o.paint, o.detail).toNonIndexed().deleteAttribute('uv'), strandGeometry(o)]), fur);
    else {
      mesh(part, skin(o.shape, o.paint, o.detail), fur);
      strands(part, o);
    }
    strands(part, { ...o, count: o.wisps ?? o.count >> 1, length: (n) => o.length(n) * 1.3, width: o.width * 0.6, lift: (o.lift ?? 0.35) + 0.15, soft: true, seed: 7, stray: o.stray ?? 1.2 });
    parent.add(part);
    return part;
  };
  const strokes = (parent: THREE.Object3D, points: THREE.Vector3[], mat: THREE.LineBasicMaterial) => {
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), mat);
    // a ray counts as touching a line from a whole unit away: whiskers would swallow taps all round a pet
    lines.raycast = () => {};
    parent.add(lines);
  };
  return { mesh, ball, strands, furry, strokes };
}

export function makeHeart(parent: THREE.Object3D) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.09);
  shape.bezierCurveTo(-0.16, 0.02, -0.08, 0.14, 0, 0.05);
  shape.bezierCurveTo(0.08, 0.14, 0.16, 0.02, 0, -0.09);
  const heart = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#ff5d7a', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  heart.visible = false;
  parent.add(heart);
  return heart;
}

/** Rises from `from` and fades, while the answer to a tap lasts. */
export function showHeart(heart: THREE.Mesh, poked: number, from: number) {
  heart.visible = poked > 0;
  if (!heart.visible) return;
  const risen = 1 - poked / 1.8;
  heart.position.set(0, from + risen * 0.45, 0);
  (heart.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - risen) * 2);
  heart.scale.setScalar(0.9 + risen * 0.4);
}

/** A few small hearts that float up one after another while `on`; unmoving at `time` 0. */
export function showHearts(hearts: THREE.Mesh[], on: boolean, time: number, facing: number, from = 0.62) {
  hearts.forEach((heart, i) => {
    heart.visible = on;
    if (!on) return;
    const risen = (time * 0.6 + (i + 0.5) / hearts.length) % 1;
    // over its head, which is out in front of it
    heart.position.set(Math.sin(facing) * 0.36 + (i - 1) * 0.11, from + risen * 0.42, Math.cos(facing) * 0.36);
    (heart.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - risen) * 2.5, risen * 6);
    heart.scale.setScalar(0.55 + risen * 0.3);
  });
}
