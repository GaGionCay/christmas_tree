/** The corgi in 3D: built and furred like the cat, posed from its state and eased from one pose to the next. */
import * as THREE from 'three';
import type { DogBrain, DogState } from '../lib/dog';
import { RADIUS, CAT_RIM } from './cat';
import { furMaterial, type Paint, type Shape, type Strands } from './petFur';
import { earGeometry, makeHeart, oval, petKit, showHeart, showHearts, snowHeight, towardViewer } from './petKit';

/** The size of the whole model, beside the cat's: a little longer and much heavier than it. */
export const DOG_SCALE = 1.7;
/** How far out it steps to let the cat by. */
const ASIDE = 1.25;
/** Height of the legs' top joint: a corgi's are short. */
const HIP = 0.2;

interface Pose {
  /** Body: height of its middle and how far the chest is raised. */
  y: number; lean: number;
  rumpY: number; rumpZ: number; chestY: number; chestZ: number;
  headY: number; headZ: number; nod: number;
  /** 0 standing, 1 lying: front legs stretched forward, hind legs folded under. */
  front: number; hind: number; tongue: number;
  /** Further from the trunk than it keeps otherwise. */
  out: number;
}

const STAND: Pose = { y: 0.34, lean: 0, rumpY: 0.35, rumpZ: -0.21, chestY: 0.34, chestZ: 0.19, headY: 0.62, headZ: 0.34, nod: 0, front: 0, hind: 0, tongue: 0, out: 0 };
const SIT: Pose = { ...STAND, y: 0.31, lean: -0.55, rumpY: 0.22, rumpZ: -0.17, chestY: 0.41, chestZ: 0.13, headY: 0.73, headZ: 0.24, hind: 1 };
export const DOG_POSES: Record<DogState, Pose> = {
  walk: STAND,
  sit: SIT,
  pant: { ...SIT, tongue: 1, nod: -0.1 },
  lie: { ...STAND, y: 0.21, rumpY: 0.21, chestY: 0.21, headY: 0.45, headZ: 0.36, front: 1, hind: 1 },
  sniff: { ...STAND, lean: 0.12, chestY: 0.29, headY: 0.26, headZ: 0.47, nod: 0.6, out: 0.05 },
  wiggle: { ...STAND, headY: 0.66, nod: -0.2, tongue: 1 },
  // flat, ears and all, while the cat goes over
  duck: { ...STAND, y: 0.19, rumpY: 0.19, chestY: 0.19, headY: 0.31, headZ: 0.43, nod: 0.2, front: 1, hind: 1 },
  // over on its back, legs tucked
  roll: { ...STAND, y: 0.22, rumpY: 0.22, chestY: 0.22, headY: 0.42, headZ: 0.36, front: 0.35, hind: 0.95, tongue: 1, out: 0.08 },
  // lying, head down over what is between its paws
  gnaw: { ...STAND, y: 0.21, rumpY: 0.21, chestY: 0.21, headY: 0.38, headZ: 0.4, nod: 0.3, front: 1, hind: 1, out: 0.12 },
  // sitting up and looking at whoever holds the food
  beg: { ...SIT, headY: 0.76, nod: -0.35, tongue: 1 },
  // standing, head right down in the bowl
  eat: { ...STAND, lean: 0.14, chestY: 0.28, headY: 0.25, headZ: 0.47, nod: 0.75 },
  lick: { ...SIT, nod: -0.05, tongue: 1 },
  // on its back, asking for a scratch or getting one
  belly: { ...STAND, y: 0.22, rumpY: 0.22, chestY: 0.22, headY: 0.42, headZ: 0.36, front: 0.35, hind: 0.7, tongue: 1 },
  // up again, pleased with itself
  jump: { ...STAND, headY: 0.68, nod: -0.3, tongue: 1 },
  // no, thank you: chin up, eyes shut
  refuse: { ...SIT, headY: 0.76, nod: -0.32 },
};
/** How far from the trunk it keeps at that angle: a little closer in at the front. */
export const dogRadius = (angle: number, width: number) => Math.max(RADIUS, width + 0.75) - 0.22 * Math.max(0, Math.cos(angle)) ** 2;

const color = (c: string) => new THREE.Color(c);
const COAT = { tan: color('#c47731'), deep: color('#9a5424'), white: color('#f1e9db'), ear: color('#d49a8b') };
const smooth = THREE.MathUtils.smoothstep;
const wave = (p: THREE.Vector3) => Math.sin(p.x * 7.3 + p.z * 3.1) * Math.sin(p.y * 6.1 - p.z * 4.7);
/** Orange-tan, darker along the back, broken up so it never looks flat. */
const tan = (p: THREE.Vector3, out: THREE.Color) =>
  out.copy(COAT.tan).lerp(COAT.deep, 0.65 * smooth(p.y + wave(p) * 0.3, 0.35, 0.95));

const paintHead: Paint = (p, out) => {
  tan(p, out);
  // white lower cheeks, and the blaze narrowing up between the eyes
  const jowl = smooth(-p.y, 0.05, 0.35) * smooth(p.z, -0.1, 0.45);
  const blaze = (1 - smooth(Math.abs(p.x), 0.1, 0.2 - 0.08 * smooth(p.y, 0.2, 0.8))) * smooth(p.z, 0.15, 0.5) * (1 - smooth(p.y, 0.75, 0.95));
  return out.lerp(COAT.white, Math.max(jowl, blaze));
};
const paintMuzzle: Paint = (p, out) => out.copy(COAT.white).lerp(COAT.tan, 0.85 * smooth(Math.abs(p.x), 0.45, 0.8) * smooth(p.y, 0.1, 0.5) * (1 - smooth(p.z, 0.1, 0.6)));
const paintLeg: Paint = (p, out) => tan(p, out).lerp(COAT.white, smooth(-p.y + p.z * 0.4, -0.25, 0.3));
const paintPaw: Paint = (_, out) => out.copy(COAT.white);

/** The middle of the standing body, which the coat's markings are measured from. */
const MID = 0.34;
/**
 * Neck, chest, body and rump as one surface for a pose, so the coat runs over all of them without a join. Each
 * direction is followed out from inside the body to where they, melted together, end.
 */
function torsoShape(pose: Pose, wag = 0): Shape {
  const blobs = [
    { x: 0, y: pose.y, z: 0, rx: 0.212, ry: 0.192, rz: 0.33, pitch: pose.lean, yaw: 0 },
    { x: 0, y: pose.chestY, z: pose.chestZ, rx: 0.188, ry: 0.192, rz: 0.155, pitch: 0, yaw: 0 },
    { x: wag * 0.035, y: pose.rumpY, z: pose.rumpZ, rx: 0.198, ry: 0.182, rz: 0.175, pitch: 0, yaw: wag * 0.3 },
    // the neck, leaning from the chest up to the head
    { x: 0, y: (pose.chestY + pose.headY) / 2, z: (pose.chestZ + pose.headZ) / 2, rx: 0.135, ry: 0.15, rz: 0.13, pitch: Math.atan2(pose.headZ - pose.chestZ, pose.headY - pose.chestY), yaw: 0 },
  ];
  const q = new THREE.Vector3(), turn = new THREE.Euler(), back = new THREE.Quaternion();
  const turns = blobs.map((b) => back.clone().setFromEuler(turn.set(b.pitch, b.yaw, 0)).invert());
  /** Negative inside. */
  const gap = (at: THREE.Vector3) => {
    let d = 9;
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      q.set(at.x - b.x, at.y - b.y, at.z - b.z);
      if (b.pitch || b.yaw) q.applyQuaternion(turns[i]);
      const x = q.x / b.rx, y = q.y / b.ry, z = q.z / b.rz;
      const e = (Math.sqrt(x * x + y * y + z * z) - 1) * Math.min(b.rx, b.ry, b.rz);
      // the smooth minimum: a fillet where two would have met in a crease
      const h = Math.max(0, 0.05 - Math.abs(d - e)) / 0.05;
      d = Math.min(d, e) - h * h * 0.0125;
    }
    return d;
  };
  return (n, out) => {
    const at = (t: number) => out.set(n.x * t, pose.y + n.y * t, n.z * t);
    let far = 0.62;
    while (far > 0.04 && gap(at(far)) > 0) far -= 0.04;
    let near = far, past = far + 0.04;
    for (let i = 0; i < 8; i++) {
      const t = (near + past) / 2;
      if (gap(at(t)) > 0) past = t;
      else near = t;
    }
    return at(near);
  };
}

/** One paint over the whole torso, by where a spot lies on the standing dog. */
function torsoCoat() {
  const shape = torsoShape(STAND), p = new THREE.Vector3();
  /** How far to the front, the bib and the rear a spot is. */
  const last = new THREE.Vector3();
  let found: { ahead: number; behind: number; bib: number; belly: number; trousers: number } | undefined;
  const where = (n: THREE.Vector3) => {
    // a hair asks for its length, its lie and its colour in turn
    if (found && last.equals(n)) return found;
    last.copy(n);
    shape(n, p).y -= MID;
    return found = {
      ahead: smooth(p.z, 0.08, 0.24),
      behind: smooth(-p.z, 0.08, 0.26),
      bib: smooth(p.z - p.y * 0.7 - Math.abs(p.x) * 0.7, 0.2, 0.36),
      belly: smooth(-p.y + wave(n) * 0.012, 0.05, 0.13),
      trousers: smooth(-p.z - p.y * 0.8, 0.27, 0.36),
    };
  };
  const q = new THREE.Vector3();
  const paint: Paint = (n, out) => {
    const { bib, belly, trousers } = where(n);
    tan(shape(n, q).setY(q.y - MID).divideScalar(0.2), out);
    return out.lerp(COAT.white, Math.max(bib, belly, trousers));
  };
  return { where, paint };
}

/** `thin` wears fewer hairs, for weak devices. */
export function buildDog(thin = false) {
  // barely cooled: the coat is meant to be orange
  const { mat: fur, soft, rim, time: stir } = furMaterial('#e2e8f2');
  const { mesh, ball, strands, furry, strokes } = petKit(fur, soft, true);
  const hairs = (n: number) => Math.round(n * (thin ? 0.55 : 1));
  const solid = (c: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness });
  const black = solid('#171110', 0.35), eyeDark = solid('#3a1f10', 0.15), pink = solid('#d9707a', 0.6);
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const flow = (x: number, y: number, z: number): Strands['flow'] => (_, out) => out.set(x, y, z);
  const coat = { pale: COAT.white, droop: 0.15 };
  const part = (parent: THREE.Object3D, o: Parameters<typeof furry>[1]) => furry(parent, { ...coat, ...o, count: hairs(o.count), wisps: hairs(o.wisps ?? o.count >> 1) });

  const group = new THREE.Group();
  group.name = 'dog';
  const self = new THREE.Group();
  group.add(self);

  const { where, paint } = torsoCoat();
  // the standing shape, and the others it can turn into: sitting, lying, sniffing, and the rear swung over
  const shapes = [STAND, DOG_POSES.sit, DOG_POSES.lie, DOG_POSES.sniff].map((pose) => torsoShape(pose)).concat(torsoShape(STAND, 1));
  const builds = shapes.map((shape) => part(new THREE.Group(), {
    shape, paint, detail: 18, count: 3100, width: 0.01, lift: 0.2,
    length: (n) => { const at = where(n); return 0.048 + 0.017 * at.bib + 0.03 * at.behind; },
    flow: (n, out) => { const at = where(n); return out.set(n.x * 0.4 * at.ahead, -0.4 - 0.6 * at.ahead + -0.1 * at.behind, -1 + 0.6 * at.ahead); },
  }));
  const torso = builds[0] as THREE.Group;
  torso.children.forEach((child, i) => {
    const base = (child as THREE.Mesh).geometry;
    for (const key of ['position', 'normal'] as const) {
      const from = base.getAttribute(key).array;
      base.morphAttributes[key] = builds.slice(1).map((b) => {
        const to = (b.children[i] as THREE.Mesh).geometry.getAttribute(key).array;
        return new THREE.Float32BufferAttribute(Float32Array.from(to, (v, j) => v - from[j]), 3);
      });
    }
    base.morphTargetsRelative = true;
    (child as THREE.Mesh).updateMorphTargets();
  });
  for (const b of builds.slice(1)) for (const child of b.children) (child as THREE.Mesh).geometry.dispose();
  self.add(torso);
  // the nub of a tail, which wags with the rear
  const rump = new THREE.Group();
  const tail = part(rump, { shape: oval(0.05, 0.045, 0.07), paint: (p, out) => tan(p, out).lerp(COAT.white, smooth(-p.y, 0, 0.6)), detail: 8, count: 160, width: 0.009, length: () => 0.07, flow: flow(0, 0.3, -1), lift: 0.4 });
  tail.position.set(0, 0.07, -0.19);
  self.add(rump);
  const head = new THREE.Group();
  part(head, {
    shape: oval(0.165, 0.14, 0.14), paint: paintHead, detail: 18, count: 1800, width: 0.0065,
    length: (n) => (n.z > 0.55 ? 0.013 : 0.033), flow: (n, out) => out.set(n.x, n.y, n.z - 1), lift: 0.2,
  });
  const muzzle = new THREE.Group();
  part(muzzle, { shape: oval(0.078, 0.06, 0.105), paint: paintMuzzle, detail: 10, count: 450, width: 0.0055, length: () => 0.01, flow: flow(0, -0.2, -1), lift: 0.15 });
  muzzle.position.set(0, -0.045, 0.13);
  head.add(muzzle);
  ball(head, 0.03, black, 0, -0.018, 0.232).scale.set(1.2, 0.85, 0.9);
  ball(head, 0.006, glint, 0.01, -0.006, 0.258);
  // the lower jaw drops to pant, the tongue over it
  const jaw = new THREE.Group();
  part(jaw, { shape: oval(0.052, 0.024, 0.075), paint: paintPaw, detail: 8, count: 120, width: 0.0055, length: () => 0.009, flow: flow(0, -0.3, -1), lift: 0.15 });
  jaw.position.set(0, -0.098, 0.135);
  head.add(jaw);
  const tongue = ball(head, 0.03, pink, 0, -0.1, 0.19);
  tongue.name = 'dog-tongue';
  // the line of the mouth, turned up at the ends for a smile
  const lips: THREE.Vector3[] = [];
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  lips.push(at(0, -0.045, 0.238), at(0, -0.078, 0.228));
  for (const s of [-1, 1]) lips.push(at(0, -0.078, 0.228), at(s * 0.035, -0.088, 0.212), at(s * 0.035, -0.088, 0.212), at(s * 0.066, -0.07, 0.176));
  strokes(head, lips, new THREE.LineBasicMaterial({ color: '#3a2420' }));
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Group();
    ball(eye, 0.027, black).scale.set(1.1, 0.95, 0.5);
    ball(eye, 0.021, eyeDark, 0, 0, 0.006).scale.set(1, 0.95, 0.55);
    ball(eye, 0.0065, glint, 0.008, 0.008, 0.019);
    eye.position.set(s * 0.072, 0.022, 0.13);
    eye.rotation.y = s * 0.4;
    eye.name = 'dog-eye';
    head.add(eye);
    return eye;
  });
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    mesh(ear, earGeometry(0.075, 0.18, 0.032, (u, v, out) => {
      out.copy(COAT.ear).lerp(COAT.tan, smooth(Math.max(Math.abs(u), v), 0.55, 0.95));
    }), fur);
    mesh(ear, earGeometry(0.079, 0.186, 0.05, (_, v, out) => out.copy(COAT.tan).lerp(COAT.deep, v * 0.5)), fur, 0, -0.002, -0.01);
    for (const see of [false, true]) {
      strands(ear, { shape: (n, out) => out.set(n.x * 0.065, 0.012 + n.y * 0.018, -0.012 + n.z * 0.02), paint: (_, out) => out.copy(COAT.tan), count: hairs(110), width: 0.008, length: () => 0.032, flow: (_, out) => out.set(0, 1, -0.2), lift: 0.25, soft: see, seed: see ? 3 : 0, pale: COAT.white });
      strands(ear, { shape: (n, out) => out.set(-s * 0.025 + n.x * 0.014, 0.035 + n.y * 0.03, -0.006 + n.z * 0.006), paint: (_, out) => out.copy(COAT.white), count: hairs(30), width: 0.004, length: () => 0.04, flow: (_, out) => out.set(s * 0.5, 0.85, 0.3), lift: 0.25, soft: see, seed: see ? 5 : 1 });
    }
    ear.position.set(s * 0.098, 0.092, -0.015);
    ear.rotation.set(-0.08, s * 0.25, -s * 0.3);
    head.add(ear);
    return ear;
  });
  self.add(head);

  const feet: THREE.Object3D[] = [];
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([side, end]) => {
    const leg = new THREE.Group();
    part(leg, { shape: oval(0.062, 0.11, 0.07), paint: paintLeg, detail: 8, count: 190, width: 0.008, length: () => 0.025, flow: flow(0, -1, -0.2), lift: 0.2 }).position.y = -0.075;
    const paw = part(leg, { shape: oval(0.06, 0.037, 0.076), paint: paintPaw, detail: 6, count: 150, wisps: 40, width: 0.0065, length: () => 0.013, flow: flow(0, -0.4, 1), lift: 0.2 });
    paw.position.set(0, -(HIP - 0.032), 0.025);
    feet.push(paw);
    leg.position.set(side * 0.118, HIP, end > 0 ? 0.22 : -0.22);
    self.add(leg);
    return leg;
  });

  const hearts = [0, 1, 2].map(() => makeHeart(group));
  const heart = makeHeart(group);
  const hit = ball(group, 0.42, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.42, 0);
  hit.name = 'dog-hit';
  group.scale.setScalar(DOG_SCALE);

  const now: Pose = { ...SIT };
  let facing = 0.45, rolled = 0, aloof = 0, first = true;
  /** How far it is bent to its bowl, and where the last bite had its mouth. */
  let atBowl = 0, bite = { dip: 0, x: 0, z: 0 };
  /** `width` is how wide the lowest branches reach; `size` shrinks it on phones. */
  const update = (brain: DogBrain, time: number, delta: number, still: boolean, theme: 'noel' | 'tet' = 'noel', width = 0, size = 1) => {
    group.scale.setScalar(DOG_SCALE * size);
    const state = brain.state, goal = DOG_POSES[state];
    const k = still || first ? 1 : 1 - Math.exp(-7 * Math.max(delta, 0));
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * k;
    const t = still ? 0 : time;
    const walking = state === 'walk';
    // after a bone it runs; home again, it trots
    const running = walking && (brain.game?.phase === 'run' || !!brain.act?.run), playing = !!brain.game?.active;

    const aside = smooth(brain.aside, 0, 1);
    // on a phone it steps less far towards the viewer and more round to the side, to stay above the bar
    const a = brain.angle - (size < 1 ? 0.14 * aside : 0);
    aloof += ((brain.act?.out ?? 0) - aloof) * k;
    const r = dogRadius(a, width) + now.out + aloof + aside * ASIDE * size;
    group.position.set(Math.sin(a) * r, snowHeight(r), Math.cos(a) * r);
    // out of or back into the path, along it, or else half towards whoever is looking
    const along = Math.atan2(Math.cos(a), -Math.sin(a)) + (brain.heading > 0 ? 0 : Math.PI);
    // busy with the bone, it lies along the path, turned a little to whoever is looking
    const busy = playing && (state === 'sniff' || state === 'gnaw');
    const to = brain.stepping ? a + (brain.stepping > 0 ? 0 : Math.PI) : walking ? along
      : brain.act?.face !== undefined ? brain.act.face : busy || brain.act ? towardViewer(along, a) : 0.45;
    facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * k;
    self.rotation.order = 'YXZ';
    self.rotation.y = facing;
    stir.value = t;
    rim.set(CAT_RIM[theme]);

    const wag = state === 'wiggle' ? Math.sin(t * 13) : 0;
    const gait = running ? 15 : 9;
    const step = walking ? Math.sin(t * gait) : 0;
    const bob = walking ? Math.abs(Math.sin(t * gait)) * (running ? 0.03 : 0.012) : 0;
    const chew = state === 'gnaw' ? Math.sin(t * 11) : 0;
    const panting = now.tongue * Math.sin(t * 11);
    const breathe = 1 + Math.sin(t * (state === 'lie' ? 1.6 : 2.4)) * 0.022 + panting * 0.012;
    // over and back: onto its back, a moment with its paws in the air, then on round
    const u = state === 'roll' ? brain.act!.t : 0;
    const goalRoll = state === 'roll' ? Math.PI * (smooth(u, 0.08, 0.36) + smooth(u, 0.64, 0.92)) : state === 'belly' ? Math.PI : rolled > Math.PI ? Math.PI * 2 : 0;
    rolled = state === 'roll' ? goalRoll : rolled + (goalRoll - rolled) * k;
    if (state !== 'roll' && Math.abs(rolled - Math.PI * 2) < 0.02) rolled = 0;
    // about the middle of its body, not its feet
    self.rotation.z = rolled;
    const middle = 0.24, lift = (state === 'wiggle' ? Math.abs(Math.sin(t * 6.5)) * 0.035 : 0) + (1 - Math.cos(rolled)) * 0.1
      // on its feet again first, then up (no lift at all with motion reduced)
      + (state === 'jump' && brain.act!.lift ? Math.sin(Math.PI * THREE.MathUtils.clamp((brain.act!.t - 0.35) / 0.65, 0, 1)) * 0.36 : 0);
    self.position.set(Math.cos(facing) * middle * Math.sin(rolled), lift + middle * (1 - Math.cos(rolled)), -Math.sin(facing) * middle * Math.sin(rolled));

    // breathing swells it about its own middle
    torso.scale.set(1, breathe, 1);
    torso.position.y = now.y * (1 - breathe) + bob;
    const shape = state === 'sit' || state === 'pant' || state === 'beg' || state === 'lick' || state === 'refuse' ? 0 : state === 'lie' || state === 'gnaw' || state === 'duck' || state === 'roll' || state === 'belly' ? 1 : state === 'sniff' || state === 'eat' ? 2 : -1;
    torso.children.forEach((child) => {
      const morph = (child as THREE.Mesh).morphTargetInfluences!;
      for (let i = 0; i < 3; i++) morph[i] += ((i === shape ? 1 : 0) - morph[i]) * k;
      morph[3] = wag;
    });
    rump.position.set(wag * 0.035, now.rumpY + bob, now.rumpZ);
    rump.rotation.set(0, wag * 0.3, wag * 0.07);
    tail.rotation.y = wag * 0.8;

    const sniffing = state === 'sniff' ? Math.sin(t * 10) : 0;
    head.position.set(sniffing * 0.012, now.headY + bob + sniffing * 0.006, now.headZ);
    head.rotation.set(now.nod + chew * 0.05, sniffing * 0.12 + (state === 'pant' ? Math.sin(t * 0.7) * 0.15 : 0), chew * 0.09);
    // at the bowl its head comes down with each bite, on the very piece it takes
    // eased in and out, so that the head never jumps as a meal begins or ends
    const eating = state === 'eat';
    if (eating) bite = { dip: brain.act!.t, ...brain.act!.aim! };
    atBowl = still || first ? Number(eating) : atBowl + (Number(eating) - atBowl) * k;
    head.position.x += (bite.x / DOG_SCALE) * atBowl;
    head.position.y += (1 - bite.dip) * 0.09 * atBowl;
    head.position.z += (bite.z / DOG_SCALE) * atBowl;
    // an eager little bounce while it asks
    if (state === 'beg') head.position.y += Math.abs(Math.sin(t * 6)) * 0.035;
    // now and then it blinks
    const shut = state === 'refuse' || (!still && time % 3.7 < 0.13);
    for (const eye of eyes) eye.scale.y = shut ? 0.12 : 1;
    jaw.rotation.x = now.tongue * (0.3 + panting * 0.06) + Math.max(0, chew) * 0.25 + (brain.act?.sniff ? 0 : (1 - bite.dip) * 0.3 * atBowl);
    jaw.position.y = -0.098 - now.tongue * 0.016;
    tongue.visible = now.tongue > 0.3;
    tongue.position.set(0, -0.1 - now.tongue * 0.012 + panting * 0.004, 0.185 + now.tongue * 0.018 + panting * 0.006);
    tongue.scale.set(0.85, 0.32, 1.45);
    tongue.rotation.x = 0.35;
    // round the lips after a meal
    if (state === 'lick') tongue.position.x = Math.sin(t * 7) * 0.035;
    const perk = brain.poked > 0 ? Math.sin(t * 24) * 0.12 : 0;
    ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * 0.3 + (i ? perk : -perk); });

    legs.forEach((leg, i) => {
      const front = i < 2;
      const down = front ? now.front : now.hind;
      // folded legs are shorter; lying, the front ones reach forward along the snow
      const fold = 1 - (front ? 0.3 : 0.55) * down;
      leg.scale.y = fold;
      leg.position.y = front ? HIP * (1 - 0.55 * down) + 0.02 * down : HIP * fold;
      leg.position.z = front ? 0.22 + 0.08 * down : -0.22 + 0.08 * down;
      // on its back it kicks, harder the better the hand is
      const kick = state === 'belly' ? Math.sin(t * (brain.act?.bliss ? 22 : 14) + i * 1.9) * (brain.act?.bliss ? 0.7 : 0.18 + 0.3 * (brain.act?.warmth ?? 0)) * (front ? 0.6 : 1) : 0;
      leg.rotation.x = (walking ? step * (i === 0 || i === 3 ? 0.5 : -0.5) : 0) - (front ? 1.45 * down : 0) + kick;
    });

    showHeart(heart, brain.poked, 1.12);
    showHearts(hearts, !!brain.act?.love, t, facing);
    first = false;
  };
  /** Where a bone held in its mouth is, in the scene. */
  const mouth = (out: THREE.Vector3) => { group.updateWorldMatrix(true, true); return head.localToWorld(out.set(0, -0.085, 0.215)); };
  const above = (out: THREE.Vector3) => out.set(0, head.position.y * group.scale.x + 0.4, 0).add(group.position);

  const spot = new THREE.Vector3();
  /** How it stands just now, for the prints it leaves. */
  const gait = () => ({
    x: group.position.x, z: group.position.z, facing: self.rotation.y, lift: self.position.y * group.scale.x,
    standing: now.front < 0.4 && now.hind < 0.4 && Math.abs(self.rotation.z) < 0.2,
    feet: feet.map((paw) => {
      paw.updateWorldMatrix(true, false);
      spot.setFromMatrixPosition(paw.matrixWorld);
      return { x: spot.x, z: spot.z };
    }),
  });

  /** A point on its head or body, in the scene. */
  const touch = (part: 'head' | 'body', at: [number, number, number], out: THREE.Vector3) => {
    group.updateWorldMatrix(true, true);
    return (part === 'head' ? head : self).localToWorld(out.set(...at));
  };

  return { group, update, rim, above, mouth, gait, touch };
}
