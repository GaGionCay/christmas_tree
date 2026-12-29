/** The cat in 3D: a few soft shapes, posed from its state and eased from one pose to the next. */
import * as THREE from 'three';
import type { CatBrain, CatState } from '../lib/cat';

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

export function buildCat() {
  const fur = new THREE.MeshStandardMaterial({ color: '#e9a15b', roughness: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fbead2', roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2f2230', roughness: 0.4 });
  const pink = new THREE.MeshStandardMaterial({ color: '#f08a98', roughness: 0.6 });
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (parent: THREE.Object3D, r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(parent, new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);

  const group = new THREE.Group();
  group.name = 'cat';
  const self = new THREE.Group(); // turned and hopped as a whole
  group.add(self);

  const body = new THREE.Group();
  ball(body, 0.21, fur);
  ball(body, 0.14, cream, 0, -0.04, 0.12);
  self.add(body);

  const head = new THREE.Group();
  ball(head, 0.17, fur);
  ball(head, 0.085, cream, 0, -0.05, 0.11);
  ball(head, 0.022, pink, 0, -0.025, 0.19);
  const tongue = mesh(head, new THREE.BoxGeometry(0.045, 0.014, 0.07), pink, 0, -0.085, 0.18);
  const eyes = [-1, 1].map((s) => ball(head, 0.026, dark, s * 0.07, 0.025, 0.15));
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    mesh(ear, new THREE.ConeGeometry(0.075, 0.15, 4), fur, 0, 0.055);
    mesh(ear, new THREE.ConeGeometry(0.038, 0.09, 4), pink, 0, 0.04, 0.035);
    ear.position.set(s * 0.1, 0.12, 0);
    head.add(ear);
    return ear;
  });
  self.add(head);

  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([side, end]) => {
    const leg = new THREE.Group();
    mesh(leg, new THREE.CylinderGeometry(0.045, 0.04, 0.2, 8), fur, 0, -0.1);
    ball(leg, 0.052, cream, 0, -0.2, 0.015);
    leg.position.set(side * 0.11, 0.22, end * 0.14);
    self.add(leg);
    return leg;
  });

  // a chain of joints, so it can flick and wrap round
  const tail = new THREE.Group();
  const joints: THREE.Group[] = [];
  let end: THREE.Object3D = tail;
  for (let i = 0; i < 7; i++) {
    const joint = new THREE.Group();
    joint.position.z = i ? -0.075 : 0;
    ball(joint, 0.055 - i * 0.003, i === 6 ? cream : fur);
    end.add(joint);
    joints.push(joint);
    end = joint;
  }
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
    const licking = state === 'groom_lick' ? Math.sin(t * 9) : 0;
    const washing = now.paws * Math.sin(t * 5);
    head.position.set(now.headX, now.headY + licking * 0.02 + walkBob(walking, t), now.headZ);
    head.rotation.set(now.nod + licking * 0.12 + washing * 0.1, now.turn, now.tilt);
    tongue.visible = state === 'groom_lick' && licking > 0;
    for (const eye of eyes) eye.scale.y = Math.max(0.12, now.eyes);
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
      heart.position.set(0, 0.95 + risen * 0.55, 0);
      (heart.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - risen) * 2);
      heart.scale.setScalar(0.9 + risen * 0.4);
    }
    first = false;
  };
  const walkBob = (walking: boolean, t: number) => (walking ? Math.sin(t * 16) * 0.012 : 0);

  return { group, update };
}
