/** Shared by the scenes behind the tree. */
import * as THREE from 'three';

export const UP = new THREE.Vector3(0, 1, 0);
/** The same village every visit. */
export const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

/** Flat near the tree, rolling into hills further out. */
export const groundAt = (x: number, z: number) => {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  const rise = Math.max(0, r - 14) / 30;
  return -0.14 + rise * (0.8 + Math.sin(a * 5 + r * 0.12) * 0.6 + Math.sin(a * 11 - r * 0.2) * 0.25);
};

export const place = (x: number, y: number, z: number, turn = 0, scale = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(scale, scale, scale));

/** A picture painted on a canvas. Undefined where nothing can be drawn. */
export function painted(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  draw(ctx);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A soft round light, for halos about lanterns and windows. */
export const halo = () => painted(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});

/** A low bank of mist, thick at the ground and gone by `height`. */
export function mist(color: THREE.Color, radius: number, height = 3, thick = 0.55) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 96, 3, true).translate(0, height / 2 - 0.3, 0);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) colors.set([color.r, color.g, color.b, thick * Math.max(0, 1 - (p.getY(i) + 0.3) / height) ** 1.3], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false }));
}

export type Put = (mat: THREE.Material, geo: THREE.BufferGeometry, at: THREE.Matrix4) => void;

/** Collects geometry per material, to be merged into one mesh each. */
export function collector() {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  return {
    put(mat: THREE.Material, geo: THREE.BufferGeometry, at: THREE.Matrix4) {
      const flat = geo.index ? geo.toNonIndexed() : geo;
      if (flat !== geo) geo.dispose();
      flat.applyMatrix4(at);
      (buckets.get(mat) ?? buckets.set(mat, []).get(mat)!).push(flat);
    },
    into(group: THREE.Group, merge: (list: THREE.BufferGeometry[]) => THREE.BufferGeometry) {
      for (const [mat, list] of buckets) {
        group.add(new THREE.Mesh(merge(list), mat));
        for (const geo of list) geo.dispose();
      }
    },
  };
}

/** A finished scene: decoration only, so a tap on it is a tap on the sky and it never gets in a card's way. */
export function finished(group: THREE.Group, updates: ((time: number) => void)[], data: { style: string; assets: string[] }) {
  group.traverse((o) => { o.raycast = () => {}; });
  group.userData = data;
  return {
    group,
    /** For scenes that put parts away according to where the camera stands. */
    view: undefined as ((camera: THREE.Vector3) => void) | undefined,
    update: (time: number) => { for (const u of updates) u(time); },
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of [m.material].flat()) { (mat as THREE.PointsMaterial | undefined)?.map?.dispose(); mat?.dispose(); }
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      });
    },
  };
}

const ramp = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * A rising lantern at `k`, from 0 where it appears to 1 where it starts again: it takes shape low down and
 * dissolves high up, unseen at both ends, so the jump back is never shown. It depends on `k` alone.
 */
export function lanternLife(k: number) {
  const born = ramp(0, 0.14, k), gone = ramp(0.74, 0.98, k);
  return { alpha: born * (1 - gone), scale: (0.6 + 0.4 * born) * (1 - 0.4 * gone), drift: gone };
}

/** Lets each instance of a mesh fade on its own, through an attribute `fade` that starts at 1. */
export function fading(mesh: THREE.InstancedMesh) {
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count).fill(1), 1);
  mesh.geometry.setAttribute('fade', fade);
  const material = mesh.material as THREE.MeshBasicMaterial;
  material.transparent = true;
  material.depthWrite = false; // a faded one must not hide what is behind it
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float fade;\nvarying float vFade;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
    shader.fragmentShader = 'varying float vFade;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= vFade;');
  };
  return fade;
}
