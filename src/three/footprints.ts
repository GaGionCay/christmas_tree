/** Paw prints pressed into the snow, filled in again by what falls: one instanced patch, reused. */
import * as THREE from 'three';
import { createStepper, type Gait } from '../lib/footprints';
import { snowHeight } from './petKit';

/** The most that lie at once: beyond it the oldest makes way. */
export const MOST_PRINTS = 200;
/** Seconds until a print is snowed over. */
export const PRINT_LIFE = 13.5;
/** Width and length of each animal's patch, pads and rim filling its middle: a cat's small and round, a corgi's bigger and longer. */
const SIZE = [[0.35, 0.34], [0.42, 0.51]] as const;

const TILE = 64;
/** One pad or toe: 1 well inside the oval, 0 outside, soft between. */
const oval = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.hypot((x - cx) / rx, (y - cy) / ry);
const inside = (d: number) => 1 - THREE.MathUtils.smoothstep(d, 0.75, 1.15);
const rimOf = (d: number) => Math.max(0, 1 - Math.abs(d - 1.35) / 0.4);

/**
 * The two shapes side by side, as depth (red) and raised edge (green). x and y run from -1 to 1 across a
 * print, y the way the animal walks.
 */
function shapes() {
  const cat = [[0, -0.32, 0.36, 0.3], [-0.46, 0.13, 0.15, 0.17], [-0.17, 0.42, 0.15, 0.18], [0.17, 0.42, 0.15, 0.18], [0.46, 0.13, 0.15, 0.17]];
  const dog = [[0, -0.38, 0.38, 0.27], [-0.43, 0.04, 0.17, 0.18], [-0.17, 0.35, 0.17, 0.2], [0.17, 0.35, 0.17, 0.2], [0.43, 0.04, 0.17, 0.18]];
  // a claw ahead of each toe
  const claws = [[-0.5, 0.29, 0.05, 0.09], [-0.19, 0.66, 0.05, 0.1], [0.19, 0.66, 0.05, 0.1], [0.5, 0.29, 0.05, 0.09]];
  const data = new Uint8Array(TILE * 2 * TILE * 4);
  [cat, [...dog, ...claws]].forEach((parts, kind) => {
    for (let j = 0; j < TILE; j++) {
      for (let i = 0; i < TILE; i++) {
        const x = ((i + 0.5) / TILE) * 2 - 1, y = ((j + 0.5) / TILE) * 2 - 1;
        let depth = 0, rim = 0;
        for (const [cx, cy, rx, ry] of parts) {
          const d = oval(x, y, cx, cy, rx, ry);
          depth = Math.max(depth, inside(d));
          rim = Math.max(rim, rimOf(d));
        }
        data.set([depth * 255, rim * (1 - depth) * 255, 0, 255], (j * TILE * 2 + kind * TILE + i) * 4);
      }
    }
  });
  const texture = new THREE.DataTexture(data, TILE * 2, TILE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // seen nearly edge on from where the camera stands, a print would otherwise blur away
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = `
attribute vec3 print; // born, kind, facing
uniform float now, life;
varying vec2 at;
varying float age, kind, facing;
void main() {
  age = clamp((now - print.x) / life, 0.0, 1.0);
  kind = print.y;
  facing = print.z;
  at = position.xz + 0.5;
  // a print that is gone takes no pixels at all
  vec3 p = position * (age < 1.0 ? 1.0 : 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`;

const fragmentShader = `
uniform sampler2D map;
uniform vec3 shade, glint;
varying vec2 at;
varying float age, kind, facing;
// falling snow blurs it: a smaller and smaller copy of the shape
vec2 look(vec2 p) { return texture2D(map, vec2((clamp(p.x, 0.0, 1.0) + kind) * 0.5, p.y), age * 3.0).rg; }
float height(vec2 p) { vec2 v = look(p); return v.g * 0.5 - v.r; }
void main() {
  vec2 e = vec2(0.045 + age * 0.05, 0.0);
  vec2 g = vec2(height(at + e.xy) - height(at - e.xy), height(at + e.yx) - height(at - e.yx));
  // to the scene's own directions, so every print is lit from the same side
  float c = cos(facing), s = sin(facing);
  vec2 world = vec2(g.x * c + g.y * s, g.y * c - g.x * s);
  float lit = dot(-world, vec2(0.51, 0.86));
  float depth = look(at).r;
  float shallow = 1.0 - 0.6 * age;
  float dark = clamp(-lit, 0.0, 1.0) + depth * 0.9;
  float light = clamp(lit * 1.1, 0.0, 1.0);
  float a = clamp(dark + light, 0.0, 0.95) * shallow * (1.0 - smoothstep(0.55, 1.0, age));
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(shade, glint, light / max(dark + light, 0.001)), a);
}`;

/** What a print needs to know of a pet's model. */
export interface Walker { gait: () => Gait }

export function buildFootprints() {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const info = new THREE.InstancedBufferAttribute(new Float32Array(MOST_PRINTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('print', info);
  const map = shapes();
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { now: { value: 0 }, life: { value: PRINT_LIFE }, map: { value: map }, shade: { value: new THREE.Color('#3b3072') }, glint: { value: new THREE.Color('#ffffff') } },
  });
  const mesh = new THREE.InstancedMesh(geometry, material, MOST_PRINTS);
  mesh.name = 'footprints';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  // the ground is what is tapped, not what is drawn on it
  mesh.raycast = () => {};

  const steppers = [createStepper(), createStepper()];
  const born = new Float64Array(MOST_PRINTS);
  const place = new THREE.Object3D();
  let next = 0, now = 0;

  const clear = () => {
    mesh.count = next = 0;
    steppers.forEach((s) => s.reset());
  };

  return {
    mesh,
    clear,
    /** Prints still to be seen. */
    get showing() { return Array.from(born.subarray(0, mesh.count)).filter((b) => now - b < PRINT_LIFE).length; },
    /**
     * One frame. `on` is false where there is no snow to mark, or with motion reduced; `pets` are the cat
     * and the dog, with nothing in the place of one put away.
     */
    update(seconds: number, on: boolean, pets: readonly (Walker | undefined)[], size = 1) {
      if (!on) {
        if (mesh.count) clear();
        return;
      }
      now += Math.min(Math.max(seconds, 0), 0.25);
      material.uniforms.now.value = now;
      let changed = false;
      pets.forEach((pet, kind) => {
        if (!pet) return steppers[kind].reset();
        for (const print of steppers[kind].step(pet.gait(), size)) {
          place.position.set(print.x, snowHeight(Math.hypot(print.x, print.z)) + 0.006, print.z);
          place.rotation.y = print.facing;
          place.scale.set(SIZE[kind][0] * size, 1, SIZE[kind][1] * size);
          place.updateMatrix();
          mesh.setMatrixAt(next, place.matrix);
          info.setXYZ(next, now, kind, print.facing);
          born[next] = now;
          next = (next + 1) % MOST_PRINTS;
          mesh.count = Math.min(MOST_PRINTS, mesh.count + 1);
          changed = true;
        }
      });
      if (changed) mesh.instanceMatrix.needsUpdate = info.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
      mesh.dispose();
    },
  };
}
