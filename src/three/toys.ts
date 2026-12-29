/** The bone and the ball of yarn: thrown in from the viewer's side, then handled by whoever they are for. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flight, FLIGHT } from '../lib/fetch';
import type { CatBrain } from '../lib/cat';
import type { DogBrain } from '../lib/dog';
import { catRadius } from './cat';
import { dogRadius } from './dog';
import { DISC, SNOW_Y } from './petKit';

/** Points kept in the trailing thread. */
const THREAD = 90;
const BALL = 0.15;

function boneGeometry() {
  const shaft = new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10).rotateZ(Math.PI / 2);
  const knobs = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([end, side]) => new THREE.SphereGeometry(0.075, 12, 10).translate(end * 0.18, 0, side * 0.055));
  return mergeGeometries([shaft, ...knobs]);
}

/** A ball with strands wound round it every which way. */
function yarnBall(wool: THREE.Material, strand: THREE.Material) {
  const ball = new THREE.Group();
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(BALL, 20, 14), wool));
  const wound = new THREE.TorusGeometry(BALL, 0.011, 5, 28);
  const turns = [[0, 0], [0.5, 0.2], [1.1, -0.3], [1.57, 0.4], [2.2, 0.9], [0.3, 1.3], [-0.5, 1.9], [-1.2, 2.5], [0.9, 2.2]];
  ball.add(new THREE.Mesh(mergeGeometries(turns.map(([x, y]) => wound.clone().rotateX(x).rotateY(y))), strand));
  wound.dispose();
  return ball;
}

/** The snow under a point so far out from the trunk. */
const floor = (r: number) => THREE.MathUtils.lerp(0, SNOW_Y, THREE.MathUtils.smoothstep(r, DISC - 0.1, DISC + 0.15));
const ground = (angle: number, r: number, out: THREE.Vector3) => out.set(Math.sin(angle) * r, floor(r), Math.cos(angle) * r);

const radial = new THREE.Vector3();
/** Where a throw comes from: the viewer's side, or past the toy's own side of the tree, never through it. */
export function throwFrom(viewer: THREE.Vector3, land: THREE.Vector3, out: THREE.Vector3) {
  radial.set(land.x, 0, land.z).normalize();
  out.set(viewer.x - land.x, 0, viewer.z - land.z).normalize();
  const inward = out.dot(radial);
  if (inward < 0) out.addScaledVector(radial, -inward).addScaledVector(radial, Math.max(0, -inward - 0.5));
  return out.setLength(2).add(land);
}

export function buildToys() {
  const group = new THREE.Group();
  group.name = 'toys';
  const solid = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: 0.12 });
  const bone = new THREE.Mesh(boneGeometry(), solid('#efe6d2', 0.55));
  bone.name = 'bone';
  const red = solid('#d93a4a', 0.95);
  const yarn = yarnBall(red, solid('#f26b78', 0.95));
  yarn.name = 'yarn';

  // the thread is a flat ribbon on the snow, two corners to each point the ball has passed
  const trail: THREE.Vector3[] = [];
  const corners = new Float32Array(THREAD * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(corners, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: THREAD * 6 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const index: number[] = [];
  for (let i = 0; i < THREAD - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(index);
  geo.setDrawRange(0, 0);
  const thread = new THREE.Mesh(geo, red);
  thread.name = 'thread';
  thread.frustumCulled = false;
  red.side = THREE.DoubleSide;
  group.add(bone, yarn, thread);

  const land = new THREE.Vector3(), from = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3(), held = new THREE.Vector3();
  /** Where a toy thrown from the viewer's side is, `t` seconds in, on its way to `land`. */
  const thrown = (t: number, viewer: THREE.Vector3, out: THREE.Vector3) => {
    const { left, height } = flight(t / FLIGHT);
    throwFrom(viewer, land, from);
    return out.lerpVectors(land, from, left).setY(land.y + height);
  };

  const lay = (to: THREE.Vector3) => {
    const last = trail.at(-1);
    if (last && Math.hypot(to.x - last.x, to.z - last.z) < 0.035) return;
    trail.push(new THREE.Vector3(to.x, floor(Math.hypot(to.x, to.z)) + 0.012, to.z));
    if (trail.length > THREAD) trail.shift();
    trail.forEach((p, i) => {
      const next = trail[Math.min(i + 1, trail.length - 1)], back = trail[Math.max(i - 1, 0)];
      side.set(back.z - next.z, 0, next.x - back.x).setLength(0.011);
      corners.set([p.x + side.x, p.y, p.z + side.z, p.x - side.x, p.y, p.z - side.z], i * 6);
    });
    geo.attributes.position.needsUpdate = true;
    geo.setDrawRange(0, Math.max(0, trail.length - 1) * 6);
  };

  /** `width` and `size` as for the pets; `mouth` says where the dog holds what it has picked up. */
  const update = (dog: DogBrain | undefined, cat: CatBrain | undefined, viewer: THREE.Vector3, mouth: (out: THREE.Vector3) => THREE.Vector3, width: number, size: number) => {
    const fetch = dog?.game.out ? dog.game : undefined;
    bone.visible = !!fetch;
    if (fetch) {
      const { spot, phase, t } = fetch;
      ground(spot, dogRadius(spot, width), land).y += 0.075 * size;
      bone.scale.setScalar(size);
      bone.rotation.set(0, spot + 0.5, 0);
      if (phase === 'watch') {
        thrown(t, viewer, bone.position);
        bone.rotation.z = flight(t / FLIGHT).left * 14;
      } else if (phase === 'gnaw') {
        mouth(bone.position);
        // across its muzzle, worried a little
        bone.rotation.set(Math.sin(t * 11) * 0.12, fetch.angle + (fetch.heading > 0 ? 0 : Math.PI) + 0.3 * -fetch.heading, 0);
      } else if (phase === 'pickup') {
        bone.position.lerpVectors(land, mouth(held), THREE.MathUtils.smoothstep(t, 0.35, 0.75));
      } else bone.position.copy(land);
    }

    const game = cat?.game.out ? cat.game : undefined;
    yarn.visible = thread.visible = !!game;
    if (!game) {
      trail.length = 0;
      geo.setDrawRange(0, 0);
      return;
    }
    const { spot, phase, t, dir } = game;
    const r = catRadius(spot, width);
    ground(spot, r, land).y += BALL * size;
    yarn.scale.setScalar(size);
    if (phase === 'watch') thrown(t, viewer, yarn.position);
    else if (phase === 'bat') {
      // knocked about between the paws: never far past where it landed, on the side away from the dog
      const rest = Math.min(1, t * 2, (7 - t) * 2);
      const along = spot - dir * (0.5 - 0.5 * Math.cos(t * 3)) * 0.11 * rest;
      ground(along, r + Math.sin(t * 4.3) * 0.22 * rest, yarn.position).y += BALL * size;
    } else yarn.position.copy(land);
    yarn.rotation.set(yarn.position.z * 7, 0, -yarn.position.x * 7);
    // nothing is left behind while it is still in the air
    if (phase !== 'watch' || t > FLIGHT * 0.62) lay(at.copy(yarn.position));
  };
  update(undefined, undefined, land, (v) => v, 0, 1);

  return { group, update };
}
