/**
 * What the towns behind the tree share: terraces climbing away from it, rows of buildings pressed shoulder
 * to shoulder all the way round, and geometry merged by slice of the circle and coloured by vertex, so the
 * slices out of view cost nothing and one that comes between a zoomed-out camera and the tree can be put
 * away.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { halo, painted, random } from './scenery';

/** The terraces, nearest first: how far out, and how high. */
export const ROWS = [{ r: 17, y: -0.14 }, { r: 22.5, y: 1.3 }, { r: 28, y: 2.8 }, { r: 34, y: 4.2 }];
/** Beyond this the camera is outside the first row, and the houses on its side must get out of the way. */
export const INSIDE = 14.5;
export const SECTORS = 8;

/** The height of the ground, in level terraces with short banks between them. */
export function terrace(x: number, z: number) {
  const r = Math.hypot(x, z);
  let y = ROWS[0].y;
  for (let i = 1; i < ROWS.length; i++) y += (ROWS[i].y - ROWS[i - 1].y) * THREE.MathUtils.smoothstep(r, ROWS[i].r - 3.2, ROWS[i].r - 1.6);
  return y;
}

export interface Placed { row: number; x: number; y: number; z: number; turn: number; width: number; scale: number }

/**
 * Fills every row right round with buildings pressed into their neighbours, each facing the tree. A weak
 * device goes without the third row.
 */
export function packRows<T extends { width: number; scale: number }>(rand: () => number, lite: boolean, make: (i: number, row: number) => T): (T & Placed)[] {
  return ROWS.flatMap(({ r, y }, row) => {
    if (lite && row === 2) return [];
    const round = Math.PI * 2 * r;
    const line: (T & Placed)[] = [];
    let covered = 0;
    // more than enough to go round, so they are squeezed together
    while (covered < round * 1.07) {
      const item = { ...make(line.length, row), row, y, x: 0, z: 0, turn: 0 };
      line.push(item);
      covered += item.width * item.scale;
    }
    const squeeze = round / covered;
    // begins beside the line of sight, so the seam is never straight behind the tree
    let along = row * 0.9;
    line.forEach((item, k) => {
      const span = item.width * item.scale * squeeze;
      const a = Math.PI + (along + span / 2) / r;
      along += span;
      // stepped back and forth, so the row never reads as a fence
      const out = r + (k % 2 ? 0.45 : -0.15) + rand() * 0.2;
      item.x = Math.sin(a) * out;
      item.z = Math.cos(a) * out;
      item.turn = a + Math.PI + (rand() - 0.5) * 0.14;
    });
    return line;
  });
}

/** Pale rough plaster or brickwork, to multiply with a colour. */
export const surface = (kind: 'plaster' | 'brick') => {
  const rand = random(kind.length * 97);
  return painted(64, 64, (ctx) => {
    ctx.fillStyle = '#f6f2f2';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(90,60,70,0.1)' : 'rgba(255,255,255,0.3)';
      ctx.fillRect(rand() * 64, rand() * 64, 2, 2);
    }
    if (kind === 'brick') {
      ctx.fillStyle = 'rgba(70,35,45,0.32)';
      for (let y = 0; y < 64; y += 8) {
        ctx.fillRect(0, y, 64, 1.5);
        for (let x = (y / 8) % 2 ? 8 : 0; x < 64; x += 16) ctx.fillRect(x, y, 1.5, 8);
      }
    }
  }) ?? null;
};

/** A material that takes its colour from each vertex, with a little of its own light in the shade. */
export const tinted = (map: THREE.Texture | null, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, map, emissive: '#7a4a66', emissiveIntensity: 0.16, roughness: 0.95, ...extra });

export interface Glow { color: string; size: number; opacity: number }

/** Gathers a town into one mesh per material and slice. */
export function createSlices<K extends string, G extends string>(materials: Record<K, THREE.Material>, glows: Record<G, Glow>) {
  const sectors = Array.from({ length: SECTORS }, () => ({ parts: new Map<K, THREE.BufferGeometry[]>(), glows: new Map<G, number[]>() }));
  let slice = sectors[0];
  const colour = new THREE.Color();

  return {
    /** What follows belongs to the slice this spot is in. */
    at(x: number, z: number) {
      const turn = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
      slice = sectors[Math.floor((turn / (Math.PI * 2)) * SECTORS) % SECTORS];
    },
    /** A geometry that brings its own vertex colours keeps them; otherwise it takes `tone`. */
    put(kind: K, tone: string, geo: THREE.BufferGeometry, at: THREE.Matrix4) {
      const flat = geo.index ? geo.toNonIndexed() : geo;
      if (flat !== geo) geo.dispose();
      flat.applyMatrix4(at);
      if (!flat.attributes.color) {
        colour.set(tone);
        const colors = new Float32Array(flat.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) colour.toArray(colors, i);
        flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      (slice.parts.get(kind) ?? slice.parts.set(kind, []).get(kind)!).push(flat);
    },
    /** A point of light, haloed. */
    glow(name: G, at: THREE.Vector3) {
      (slice.glows.get(name) ?? slice.glows.set(name, []).get(name)!).push(at.x, at.y, at.z);
    },
    finish(group: THREE.Group) {
      const map = halo();
      const spots = new Map<G, THREE.PointsMaterial>();
      if (map) for (const [name, g] of Object.entries(glows) as [G, Glow][]) {
        spots.set(name, new THREE.PointsMaterial({ map, color: g.color, size: g.size, transparent: true, opacity: g.opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      }
      const slices = sectors.map((sector, i) => {
        const holder = new THREE.Group();
        holder.name = 'village-slice';
        holder.userData.angle = ((i + 0.5) / SECTORS) * Math.PI * 2;
        for (const [kind, list] of sector.parts) {
          holder.add(new THREE.Mesh(mergeGeometries(list), materials[kind]));
          for (const geo of list) geo.dispose();
        }
        for (const [name, positions] of sector.glows) {
          const material = spots.get(name);
          if (!material) continue;
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          holder.add(new THREE.Points(geo, material));
        }
        group.add(holder);
        return holder;
      });
      /** Puts away the slices that stand between a zoomed-out camera and the tree. */
      return (camera: THREE.Vector3) => {
        const outside = Math.hypot(camera.x, camera.z) > INSIDE;
        const facing = Math.atan2(camera.x, camera.z);
        for (const s of slices) {
          const off = Math.atan2(Math.sin(s.userData.angle - facing), Math.cos(s.userData.angle - facing));
          s.visible = !outside || Math.abs(off) > 0.95;
        }
      };
    },
  };
}
