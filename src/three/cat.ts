/** The cat in 3D: a longhaired tabby, posed from its state and eased from one pose to the next. */
import * as THREE from 'three';
import type { CatBrain, CatState } from '../lib/cat';
import { COAT, furMaterial, paintBody, paintHead, paintRuff, painted, tuftGeometry, type Paint, type Tufts } from './catFur';

const RADIUS = 2.2;

interface Pose {
  /** Body: how far the chest is raised, how high it rides, how long and round it is. */
  lean: number; y: number; length: number; round: number;
  headY: number; headZ: number; headX: number; nod: number; turn: number; tilt: number;
  legs: number; paws: number; tailLift: number; tailCurl: number; eyes: number;
}

const SIT: Pose = { lean: -0.75, y: 0.24, length: 1.15, round: 1, headY: 0.56, headZ: 0.17, headX: 0, nod: 0, turn: 0, tilt: 0, legs: 1, paws: 0, tailLift: 0.1, tailCurl: 1, eyes: 1 };
export const CAT_POSES: Record<CatState, Pose> = {
  sit: SIT,
  orbit_tree: { ...SIT, lean: 0, y: 0.27, length: 1.45, headY: 0.43, headZ: 0.34, tailLift: 1.1, tailCurl: 0.15 },
  groom_lick: { ...SIT, headY: 0.42, headZ: 0.12, headX: 0.14, nod: 0.75, turn: 1.1 },
  face_wash: { ...SIT, nod: 0.3, paws: 1, eyes: 0.15 },
  // a ball: head down at the flank, tail right round, no legs to be seen
  curled_sleep: { ...SIT, lean: 0, y: 0.16, length: 1.05, round: 1.2, headY: 0.17, headZ: 0.14, headX: 0.17, nod: 0.55, turn: 0.9, tilt: 0.35, legs: 0, tailLift: -0.15, tailCurl: 1.9, eyes: 0.1 },
  // stretched out in the warmth: long and low, chin up, paws ahead, tail trailing
  warm_loaf_rest: { ...SIT, lean: 0, y: 0.14, length: 1.6, round: 0.95, headY: 0.34, headZ: 0.36, legs: 0.3, tailLift: -0.05, tailCurl: 0.1, eyes: 0.45 },
  excited_look_up: { ...SIT, lean: -0.9, y: 0.27, headY: 0.62, nod: -0.55, tilt: 0.3, tailLift: 1.3, tailCurl: 0.2 },
};

/** Warm edge light for each season: enough to lift the outline, short of the bloom. */
export const CAT_RIM = { noel: '#6e5230', tet: '#5c3814' } as const;

export function buildCat() {
  const { mat: fur, rim } = furMaterial();
  const solid = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const cream = solid('#e6d8bf', 0.95);
  const liner = solid('#1c1512', 0.5);
  const nose = solid('#b9675a', 0.55);
  const pink = solid('#d9918c', 0.8);
  const iris = new THREE.MeshStandardMaterial({ color: '#c3d12e', emissive: '#5b6408', roughness: 0.25 });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const whisker = new THREE.LineBasicMaterial({ color: '#f7f4ee' });
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (parent: THREE.Object3D, r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(parent, new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);
  const furry = (parent: THREE.Object3D, r: number, paint: Paint, detail = 16) =>
    mesh(parent, painted(new THREE.SphereGeometry(r, detail * 2, detail), paint), fur);
  const tufts = (parent: THREE.Object3D, options: Tufts) => mesh(parent, tuftGeometry(options), fur);
  const flat = (color: THREE.Color): Paint => (_, out) => out.copy(color);

  const group = new THREE.Group();
  group.name = 'cat';
  const self = new THREE.Group(); // turned and hopped as a whole
  group.add(self);

  const body = new THREE.Group();
  furry(body, 0.21, paintBody, 20);
  tufts(body, { count: 850, radius: 0.21, length: 0.065, width: 0.03, paint: paintBody });
  self.add(body);

  // the collar hangs from the head's place but does not turn with it
  const ruff = new THREE.Group();
  tufts(ruff, {
    count: 520, radius: 0.125, length: 0.11, width: 0.032, paint: paintRuff, sweep: [0, -0.9, 0.15],
    keep: (p) => p.y < 0.25,
  });
  self.add(ruff);

  const head = new THREE.Group();
  furry(head, 0.17, paintHead, 24);
  // long on the cheeks and the back of the head, bare over the face
  tufts(head, {
    count: 520, radius: 0.17, length: 0.04, width: 0.024, paint: paintHead, sweep: [0, -0.3, -0.8],
    keep: (p) => p.z < 0.55,
  });
  tufts(head, {
    count: 420, radius: 0.15, length: 0.085, width: 0.026, paint: paintHead, sweep: [0, -0.55, -0.35],
    keep: (p) => Math.abs(p.x) > 0.55 && p.y < 0.05 && p.z < 0.65,
  });
  for (const s of [-1, 1]) {
    const puff = ball(head, 0.046, cream, s * 0.033, -0.052, 0.141);
    puff.scale.set(1.05, 0.85, 0.85);
  }
  ball(head, 0.034, cream, 0, -0.092, 0.122);
  ball(head, 0.021, nose, 0, -0.022, 0.186).scale.set(1.25, 0.8, 0.8);
  const lines: number[] = [0, -0.035, 0.203, 0, -0.058, 0.19, 0, -0.058, 0.19, 0.024, -0.072, 0.18, 0, -0.058, 0.19, -0.024, -0.072, 0.18];
  const hairs: number[] = [];
  for (const s of [-1, 1]) {
    for (const [lift, drop] of [[0.03, 0.01], [0.002, -0.025], [-0.022, -0.06]]) {
      const bend = [s * 0.14, -0.05 + lift, 0.17];
      hairs.push(s * 0.045, -0.05 + lift * 0.3, 0.176, ...bend, ...bend, s * 0.23, -0.05 + drop, 0.13);
    }
  }
  const strokes = (points: number[], mat: THREE.LineBasicMaterial) => {
    head.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), mat));
  };
  strokes(hairs, whisker);
  strokes(lines, new THREE.LineBasicMaterial({ color: '#3a2a24' }));
  const tongue = mesh(head, new THREE.BoxGeometry(0.04, 0.012, 0.07), pink, 0, -0.092, 0.175);
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Group();
    ball(eye, 0.037, liner).scale.set(1.08, 0.94, 0.45);
    ball(eye, 0.031, iris, 0, 0, 0.007).scale.set(1, 0.9, 0.5);
    ball(eye, 0.027, liner, 0, 0, 0.018).scale.set(0.27, 0.92, 0.3);
    ball(eye, 0.0065, glint, 0.011, 0.011, 0.028);
    eye.position.set(s * 0.065, 0.022, 0.151);
    eye.scale.setScalar(0.88);
    eye.rotation.y = s * 0.3;
    eye.name = 'cat-eye';
    head.add(eye);
    return eye;
  });
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    mesh(ear, painted(new THREE.ConeGeometry(0.068, 0.135, 12), flat(COAT.brown)), fur, 0, 0.048);
    mesh(ear, new THREE.ConeGeometry(0.042, 0.095, 8), pink, 0, 0.034, 0.037);
    // a wisp at the tip, and pale fringe inside
    for (const [x, y, z, length, tilt, mat] of [
      [0, 0.13, 0, 0.055, 0, liner], [-0.02, 0.02, 0.068, 0.075, -0.35, cream],
      [0.005, 0.015, 0.072, 0.09, -0.1, cream], [0.028, 0.012, 0.064, 0.065, 0.2, cream],
    ] as const) mesh(ear, new THREE.ConeGeometry(0.007, length, 4), mat, x, y, z).rotation.z = tilt;
    // fur round the foot of the ear
    const base = new THREE.Group();
    tufts(base, { count: 70, radius: 0.045, length: 0.05, width: 0.016, paint: flat(COAT.brown), sweep: [0, 0.5, -0.4], keep: (p) => p.z < 0.3 });
    base.position.y = 0.005;
    ear.add(base);
    ear.position.set(s * 0.1, 0.125, 0);
    head.add(ear);
    return ear;
  });
  self.add(head);

  const paintLeg: Paint = (p, out) => out.copy(COAT.brown).lerp(COAT.charcoal, Math.sin(p.y * 14) > 0.4 ? 0.75 : 0).lerp(COAT.taupe, 0.2);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([side, end]) => {
    const leg = new THREE.Group();
    mesh(leg, painted(new THREE.CylinderGeometry(0.058, 0.046, 0.2, 12, 6), paintLeg), fur, 0, -0.1);
    const thigh = new THREE.Group();
    tufts(thigh, { count: 80, radius: 0.052, length: 0.05, width: 0.022, paint: paintLeg, sweep: [0, -1, 0] });
    thigh.position.y = -0.07;
    leg.add(thigh);
    ball(leg, 0.056, cream, 0, -0.2, 0.018).scale.set(1, 0.75, 1.15);
    leg.position.set(side * 0.11, 0.22, end * 0.14);
    self.add(leg);
    return leg;
  });

  // a chain of joints, so it can flick and wrap round; widest past the middle, like a plume
  const tail = new THREE.Group();
  const joints: THREE.Group[] = [];
  let end: THREE.Object3D = tail;
  [0.054, 0.064, 0.072, 0.075, 0.071, 0.061, 0.046].forEach((r, i) => {
    const joint = new THREE.Group();
    joint.position.z = i ? -0.075 : 0;
    const ringed: Paint = (p, out) => paintBody(p, out).lerp(COAT.charcoal, i % 2 ? 0.6 : 0).lerp(COAT.charcoal, i === 6 ? 0.7 : 0);
    furry(joint, r, ringed, 8);
    tufts(joint, { count: 110, radius: r, length: 0.07, width: 0.026, paint: ringed, sweep: [0, -0.1, -0.8] });
    end.add(joint);
    joints.push(joint);
    end = joint;
  });
  self.add(tail);

  const shape = new THREE.Shape();
  shape.moveTo(0, -0.09);
  shape.bezierCurveTo(-0.16, 0.02, -0.08, 0.14, 0, 0.05);
  shape.bezierCurveTo(0.08, 0.14, 0.16, 0.02, 0, -0.09);
  const heart = mesh(group, new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#ff5d7a', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  heart.visible = false;

  // a finger-sized target
  const hit = ball(group, 0.45, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.3, 0);
  hit.name = 'cat-hit';
  group.scale.setScalar(1.15);

  const now: Pose = { ...SIT };
  let facing = 0, first = true;
  const update = (brain: CatBrain, time: number, delta: number, still: boolean) => {
    const state = brain.state, goal = CAT_POSES[state];
    const k = still || first ? 1 : 1 - Math.exp(-7 * Math.max(delta, 0));
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * k;
    const t = still ? 0 : time;
    const walking = state === 'orbit_tree';

    const a = brain.angle;
    // a little closer in at the front, to stay above the bar along the bottom of the screen
    const r = RADIUS - 0.25 * Math.max(0, Math.cos(a));
    group.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    // forwards along the path, up at the tree, or else half towards whoever is looking
    const to = walking ? Math.atan2(Math.cos(a), -Math.sin(a)) : state === 'excited_look_up' ? Math.atan2(-Math.sin(a), -Math.cos(a)) + 0.9 : -0.45;
    facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * k;
    self.rotation.y = facing;
    self.position.y = state === 'excited_look_up' ? Math.abs(Math.sin(t * 7)) * 0.07 : 0;

    const breathe = 1 + Math.sin(t * (state === 'curled_sleep' ? 1.3 : 2.2)) * 0.03;
    body.position.y = now.y;
    body.rotation.x = now.lean;
    body.scale.set(now.round, now.round * breathe, now.length);
    rim.set(CAT_RIM[brain.theme]);
    const licking = state === 'groom_lick' ? Math.sin(t * 9) : 0;
    const washing = now.paws * Math.sin(t * 5);
    head.position.set(now.headX, now.headY + licking * 0.02 + walkBob(walking, t), now.headZ);
    head.rotation.set(now.nod + licking * 0.12 + washing * 0.1, now.turn, now.tilt);
    // the collar stays on the chest, under the chin, and flattens as the cat curls up
    ruff.position.set(head.position.x * 0.5, head.position.y - 0.13, head.position.z * 0.75);
    ruff.scale.setScalar(0.65 + 0.35 * now.legs);
    tongue.visible = state === 'groom_lick' && licking > 0;
    for (const eye of eyes) eye.scale.y = 0.88 * Math.max(0.1, now.eyes);
    const twitch = brain.poked > 0 || state === 'excited_look_up' ? Math.sin(t * 28) * 0.25 : 0;
    ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * 0.25 + (i ? twitch : 0); });

    legs.forEach((leg, i) => {
      leg.visible = now.legs > 0.05;
      const front = i < 2;
      leg.scale.y = now.legs;
      leg.position.y = 0.22 * Math.max(now.legs, 0.3);
      // lying down, the front paws reach forward
      leg.rotation.set(walking ? Math.sin(t * 8 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : front && now.legs < 0.9 ? -1.35 : 0, 0, 0);
      // one front paw comes up to the face and goes round
      if (i === 1 && now.paws > 0.05) {
        leg.position.y = 0.22 + now.paws * 0.2;
        leg.rotation.set(-2.3 * now.paws + washing * 0.35, 0, washing * 0.25);
      }
    });

    const flick = brain.poked > 0 || state === 'excited_look_up' ? Math.sin(t * 12) * 0.25 : Math.sin(t * 1.7) * 0.05;
    tail.position.set(0, Math.max(0.06, now.y - 0.1), -0.22);
    joints.forEach((joint, i) => joint.rotation.set(now.tailLift * (i < 3 ? 0.4 : 0.1), now.tailCurl * 0.42 + flick * (i / 4), 0));

    heart.visible = brain.poked > 0;
    if (heart.visible) {
      const risen = 1 - brain.poked / 1.8;
      heart.position.set(0, 1.02 + risen * 0.55, 0);
      (heart.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - risen) * 2);
      heart.scale.setScalar(0.9 + risen * 0.4);
    }
    first = false;
  };
  const walkBob = (walking: boolean, t: number) => (walking ? Math.sin(t * 16) * 0.012 : 0);

  return { group, update, rim };
}
