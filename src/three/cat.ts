/** The cat in 3D: a longhaired tabby, posed from its state and eased from one pose to the next. */
import * as THREE from 'three';
import type { CatBrain, CatState } from '../lib/cat';
import { COAT, furMaterial, geometry, paintBody, paintHead, paintRuff, paintTrunk, skin, strandGeometry, type Paint, type Shape, type Strands } from './catFur';

/** How far from the trunk it walks: clear of the lowest branches, the lanterns and the other sleeper. */
const RADIUS = 2.87;
/** The snow disc under the tree ends here; the ground beyond lies this much lower. */
const DISC = 2.35, SNOW_Y = -0.14;
/** Grown: the size of the whole model. */
export const CAT_SCALE = 1.7;
/** Sizes of the head and the eyes against the rest of it. */
const HEAD = 0.86, EYES = 0.88;

interface Pose {
  /** Body: how far the chest is raised, how high it rides, how long and round it is. */
  lean: number; y: number; length: number; round: number;
  headY: number; headZ: number; headX: number; nod: number; turn: number; tilt: number;
  legs: number; paws: number; tailLift: number; tailCurl: number; eyes: number;
}

const SIT: Pose = { lean: -0.75, y: 0.31, length: 1.25, round: 1, headY: 0.73, headZ: 0.22, headX: 0, nod: 0, turn: 0, tilt: 0, legs: 1, paws: 0, tailLift: 0.1, tailCurl: 1.3, eyes: 1 };
export const CAT_POSES: Record<CatState, Pose> = {
  sit: SIT,
  orbit_tree: { ...SIT, lean: 0, y: 0.35, length: 1.55, headY: 0.55, headZ: 0.44, tailLift: 1.1, tailCurl: 0.15 },
  groom_lick: { ...SIT, headY: 0.55, headZ: 0.17, headX: 0.15, nod: 0.75, turn: 1.1 },
  face_wash: { ...SIT, nod: 0.3, paws: 1, eyes: 0.15 },
  // a ball: head down at the flank, tail right round, no legs to be seen
  curled_sleep: { ...SIT, lean: 0, y: 0.17, length: 1.15, round: 1.2, headY: 0.19, headZ: 0.19, headX: 0.17, nod: 0.55, turn: 0.9, tilt: 0.35, legs: 0, tailLift: -0.15, tailCurl: 1.9, eyes: 0.1 },
  // stretched out in the warmth: long and low, chin up, paws ahead, tail trailing
  warm_loaf_rest: { ...SIT, lean: 0, y: 0.15, length: 1.7, round: 0.95, headY: 0.39, headZ: 0.47, legs: 0.3, tailLift: -0.05, tailCurl: 0.1, eyes: 0.45 },
  excited_look_up: { ...SIT, lean: -0.9, y: 0.34, headY: 0.79, nod: -0.55, tilt: 0.3, tailLift: 1.3, tailCurl: 0.2 },
};

/** Warm edge light for each season: enough to lift the outline, short of the bloom. */
export const CAT_RIM = { noel: '#6e5230', tet: '#5c3814' } as const;

/** An egg with the given half-widths. */
const oval = (x: number, y: number, z: number): Shape => (n, out) => out.set(n.x * x, n.y * y, n.z * z);

const bump = (n: THREE.Vector3, x: number, y: number, z: number, size: number) =>
  Math.exp(-((Math.abs(n.x) - x) ** 2 + (n.y - y) ** 2 + (n.z - z) ** 2) / (size * size));

/** A grown cat's face: wide at the cheeks, flat on top, with a muzzle and whisker pads that stand out. */
const headShape: Shape = (n, out) => {
  const cheek = bump(n, 0.82, -0.34, 0.45, 0.42);
  out.set(n.x * 0.14 * (1 + 0.18 * cheek), n.y * (n.y > 0 ? 0.116 : 0.122), n.z * 0.124);
  const muzzle = bump(n, 0, -0.34, 0.94, 0.3), pads = bump(n, 0.17, -0.44, 0.88, 0.14);
  out.z += 0.056 * muzzle + 0.018 * pads + 0.01 * bump(n, 0, -0.1, 0.99, 0.2) - 0.007 * bump(n, 0.4, 0.1, 0.9, 0.16);
  return out;
};
const onHead = (x: number, y: number, z: number, proud = 0) => {
  const n = new THREE.Vector3(x, y, z).normalize(), at = headShape(n, new THREE.Vector3());
  return at.addScaledVector(n, proud);
};
const EYE = [0.43, 0.09, 0.9] as const;

/** Short and fine over the nose and round the eyes, long on the cheeks and the back of the head. */
const headFur = (n: THREE.Vector3) => {
  if (bump(n, ...EYE, 0.17) > 0.45 || bump(n, 0, -0.2, 0.98, 0.12) > 0.5) return 0;
  const face = THREE.MathUtils.smoothstep(n.z, 0.35, 0.85);
  const cheek = THREE.MathUtils.smoothstep(Math.abs(n.x), 0.45, 0.85) * (1 - THREE.MathUtils.smoothstep(n.y, -0.1, 0.35));
  return THREE.MathUtils.lerp(0.04, 0.009, face) + 0.072 * cheek * (1 - 0.45 * face);
};

/** Height of the legs' top joint. */
const HIP = 0.3;

/** An ear: a cupped triangle, its hollow facing forwards. */
function earGeometry(width: number, height: number, depth: number, paint: (u: number, v: number, out: THREE.Color) => void) {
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

/** Amber #d4901e with a #8a5512 ring. Fed in deeper, so the filmic tone curve brings them out at those values. */
function ringed(geo: THREE.BufferGeometry, radius: number) {
  const at = geo.getAttribute('position'), amber = new THREE.Color('#cc7f15'), rim = new THREE.Color('#81571c'), c = new THREE.Color();
  const color: number[] = [];
  for (let i = 0; i < at.count; i++) {
    c.copy(amber).lerp(rim, THREE.MathUtils.smoothstep(Math.hypot(at.getX(i), at.getY(i)) / radius, 0.55, 0.85));
    color.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
}

export function buildCat() {
  const { mat: fur, soft, rim, time: stir } = furMaterial();
  const solid = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const liner = solid('#1c1512', 0.5);
  const nose = solid('#8a4f43', 0.8);
  const noseEdge = solid('#4a2a26', 0.7);
  const pink = solid('#d9918c', 0.8);
  // unlit, so the amber stays amber whatever lamps the season brings
  const iris = new THREE.MeshBasicMaterial({ vertexColors: true });
  const pupil = solid('#000000', 0.35);
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const line = (color: string, opacity: number) => new THREE.LineBasicMaterial({ color, opacity, transparent: opacity < 1 });
  const whisker = line('#fbf7f0', 0.4);
  const mouth = line('#3a2a24', 1);
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (parent: THREE.Object3D, r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(parent, new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);
  const strands = (parent: THREE.Object3D, options: Strands) => mesh(parent, strandGeometry(options), options.soft ? soft : fur);
  /** Skin, a dense under-layer, and long see-through hairs over it. */
  const furry = (parent: THREE.Object3D, o: Omit<Strands, 'soft' | 'seed'> & { detail?: number; wisps?: number }) => {
    const part = new THREE.Group();
    mesh(part, skin(o.shape, o.paint, o.detail), fur);
    strands(part, o);
    strands(part, { ...o, count: o.wisps ?? o.count >> 1, length: (n) => o.length(n) * 1.3, width: o.width * 0.6, lift: (o.lift ?? 0.35) + 0.15, soft: true, seed: 7, stray: o.stray ?? 1.2 });
    parent.add(part);
    return part;
  };
  const strokes = (parent: THREE.Object3D, points: THREE.Vector3[], mat: THREE.LineBasicMaterial) => {
    parent.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), mat));
  };
  const flow = (x: number, y: number, z: number): Strands['flow'] => (_, out) => out.set(x, y, z);

  const group = new THREE.Group();
  group.name = 'cat';
  const self = new THREE.Group(); // turned and hopped as a whole
  group.add(self);

  const body = new THREE.Group();
  furry(body, {
    shape: oval(0.205, 0.195, 0.245), paint: paintTrunk, detail: 16, count: 2600, width: 0.009,
    length: (n) => 0.085 + 0.03 * Math.max(0, -n.y), flow: flow(0, -0.45, -1), lift: 0.3,
    // only the chest is coloured along its length; flanks and back keep one colour to a hair
    where: (at, out, n) => (n.z - n.y * 0.6 > 0.5 ? out.set(at.x / 0.205, at.y / 0.195, at.z / 0.245).normalize() : out.copy(n)),
  });
  self.add(body);

  // hips and thighs, which give it its weight when it sits
  const haunches = [-1, 1].map((s) => furry(self, {
    shape: oval(0.095, 0.14, 0.155), paint: paintBody, detail: 8, count: 550, width: 0.0085,
    length: () => 0.065, flow: flow(s * 0.2, -0.7, -0.7),
  }));

  // the chest and the long collar hang from the head's place but do not turn with it
  const ruff = new THREE.Group();
  furry(ruff, {
    shape: oval(0.175, 0.17, 0.13), paint: paintRuff, detail: 12, count: 1600, width: 0.0085,
    length: (n) => (n.y > 0.75 ? 0.05 : n.y < -0.5 ? 0.045 : 0.085 + 0.04 * Math.max(0, n.z)), flow: (n, out) => out.set(n.x * 0.6, -1, 0.05),
    lift: 0.3, droop: 0.15,
    // by true height, so that a tip hanging below the chest is coloured for where it hangs
    where: (at, out) => out.set(at.x / 0.175, at.y / 0.17, 0).setZ(Math.sqrt(Math.max(0.1, 1 - out.x * out.x - out.y * out.y))),
  });
  self.add(ruff);

  const head = new THREE.Group();
  // the fur grows away from the tip of the nose
  furry(head, {
    shape: headShape, paint: paintHead, detail: 24, count: 3500, wisps: 1100, width: 0.0062, length: headFur,
    flow: (n, out) => out.set(n.x, n.y + 0.15 - 0.55 * Math.abs(n.x), n.z - 1), lift: 0.24, droop: 0.16, stray: 1.15,
  });

  // the nose: a small rounded triangle, edged darker
  const tip = onHead(0, -0.2, 0.98, 0.004);
  // flat across the top, drawn down to a point over the cleft of the lip
  const nosePart = (size: number, mat: THREE.Material, z: number) => {
    const outline = new THREE.Shape();
    outline.moveTo(-size, size * 0.35);
    outline.quadraticCurveTo(0, size * 0.85, size, size * 0.35);
    outline.quadraticCurveTo(size * 0.75, -size * 0.35, 0, -size * 0.8);
    outline.quadraticCurveTo(-size * 0.75, -size * 0.35, -size, size * 0.35);
    const geo = new THREE.ExtrudeGeometry(outline, { depth: 0.006, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 });
    mesh(head, geo, mat, tip.x, tip.y, tip.z + z);
  };
  nosePart(0.0185, noseEdge, -0.008);
  nosePart(0.015, nose, -0.005);
  const lip = (x: number, y: number) => onHead(x, y, 0.9, 0.006);
  const cleft = lip(0, -0.4), chin = lip(0, -0.5);
  const lips = [tip.clone().add(new THREE.Vector3(0, -0.012, 0.004)), cleft, cleft, chin];
  for (const s of [-1, 1]) lips.push(chin, lip(s * 0.11, -0.55), lip(s * 0.11, -0.55), lip(s * 0.21, -0.52));
  strokes(head, lips, mouth);
  const hairs: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const from = onHead(s * (0.2 + (i % 3) * 0.045), -0.36 - (i % 4) * 0.04, 0.9);
      const curve = new THREE.QuadraticBezierCurve3(
        from,
        from.clone().add(new THREE.Vector3(s * 0.12, 0.022 - i * 0.008, 0.055)),
        from.clone().add(new THREE.Vector3(s * (0.2 + 0.035 * Math.sin(i * 2.3)), -0.02 - i * 0.022, 0)),
      );
      const at = curve.getPoints(8);
      for (let j = 0; j < 8; j++) hairs.push(at[j], at[j + 1]);
    }
  }
  strokes(head, hairs, whisker);
  const tongue = mesh(head, new THREE.BoxGeometry(0.03, 0.009, 0.05), pink, 0, chin.y - 0.004, chin.z - 0.008);
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Group();
    ball(eye, 0.03, liner).scale.set(1.16, 0.98, 0.42);
    const disc = ball(eye, 0.0255, iris, 0, 0, 0.0045);
    disc.scale.set(1.1, 0.97, 0.5);
    ringed(disc.geometry, 0.0255);
    ball(eye, 0.022, pupil, 0, 0, 0.0145).scale.set(0.25, 0.9, 0.3);
    ball(eye, 0.0045, glint, 0.009, 0.009, 0.021);
    eye.position.copy(onHead(s * EYE[0], EYE[1], EYE[2], -0.002));
    eye.rotation.set(0, s * 0.3, s * 0.08);
    eye.scale.setScalar(EYES);
    eye.name = 'cat-eye';
    head.add(eye);
    return eye;
  });

  const hollow = COAT.base.clone().lerp(new THREE.Color('#b98a7c'), 0.55);
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    mesh(ear, earGeometry(0.066, 0.135, 0.035, (u, v, out) => {
      // pinkish tan in the hollow, darkening to the rim
      const edge = THREE.MathUtils.smoothstep(Math.max(Math.abs(u), v), 0.55, 1);
      out.copy(hollow).lerp(COAT.dark, 0.6 * THREE.MathUtils.smoothstep(v, 0.25, 0.9)).lerp(COAT.base, edge);
    }), fur);
    // the furred back
    mesh(ear, earGeometry(0.069, 0.14, 0.05, (_, v, out) => out.copy(COAT.base).lerp(COAT.dark, v * 0.6)), fur, 0, -0.001, -0.009);
    const hair = (shape: Shape, color: THREE.Color, o: Pick<Strands, 'count' | 'flow' | 'width'> & { long: number }) => {
      for (const see of [false, true]) {
        strands(ear, { ...o, shape, paint: (_, out) => out.copy(color), length: () => o.long, soft: see, seed: see ? 3 : 0, lift: 0.25, droop: 0 });
      }
    };
    // long pale tufts from the inner edge across the hollow, a fine brush at the tip, fur round the foot
    hair((n, out) => out.set(-s * 0.032 + n.x * 0.012, 0.035 + n.y * 0.03, -0.004 + n.z * 0.006), COAT.cream, { count: 90, width: 0.004, long: 0.068, flow: (_, out) => out.set(s * 0.55, 0.8, 0.3) });
    hair((n, out) => out.set(n.x * 0.004, 0.13 + n.y * 0.006, n.z * 0.004 - 0.008), COAT.base.clone().lerp(COAT.dark, 0.6), { count: 30, width: 0.004, long: 0.045, flow: (_, out) => out.set(s * 0.25, 1, 0) });
    hair((n, out) => out.set(n.x * 0.06, 0.004 + n.y * 0.016, -0.012 + n.z * 0.022), COAT.base, { count: 130, width: 0.008, long: 0.035, flow: (_, out) => out.set(0, 1, -0.2) });
    ear.position.set(s * 0.09, 0.071, -0.008);
    ear.scale.setScalar(0.88);
    ear.rotation.y = s * 0.28;
    head.add(ear);
    return ear;
  });
  head.scale.setScalar(HEAD);
  self.add(head);

  const paintLeg: Paint = (p, out) => out.copy(COAT.base).lerp(COAT.tan, 0.3).lerp(COAT.dark, THREE.MathUtils.smoothstep(Math.sin(p.y * 13 + p.x * 2), -0.3, 0.7) * 0.85);
  const paintPaw: Paint = (p, out) => paintLeg(p, out).lerp(COAT.tan, 0.6 * THREE.MathUtils.smoothstep(p.z, 0.4, 0.95));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([side, end]) => {
    const leg = new THREE.Group();
    furry(leg, {
      shape: oval(0.056, 0.17, 0.062), paint: paintLeg, detail: 8, count: 280, width: 0.0075,
      length: (n) => (n.y > -0.5 ? 0.045 : 0.02), flow: flow(0, -1, -0.15), lift: 0.2, droop: 0.1,
    }).position.y = -0.12;
    const paw = furry(leg, {
      shape: oval(0.058, 0.042, 0.072), paint: paintPaw, detail: 6, count: 240, wisps: 60, width: 0.006,
      length: () => 0.018, flow: flow(0, -0.4, 1), lift: 0.2, droop: 0.2,
    });
    paw.position.set(0, -(HIP - 0.032), 0.022);
    // the creases between the toes
    const toes: THREE.Vector3[] = [];
    for (const x of [-0.019, 0, 0.019]) toes.push(new THREE.Vector3(x, 0.01, 0.074), new THREE.Vector3(x, -0.022, 0.07));
    strokes(paw, toes, mouth);
    leg.position.set(side * 0.105, HIP, end > 0 ? 0.21 : -0.17);
    self.add(leg);
    return leg;
  });

  // a chain of joints, so it can flick and wrap round; widest past the middle, like a plume
  const tail = new THREE.Group();
  const joints: THREE.Group[] = [];
  let end: THREE.Object3D = tail;
  [0.05, 0.062, 0.072, 0.079, 0.083, 0.082, 0.077, 0.069, 0.057, 0.04].forEach((r, i) => {
    const joint = new THREE.Group();
    joint.position.z = i ? -0.088 : 0;
    const ringed: Paint = (p, out) => paintBody(p, out).lerp(COAT.dark, i % 2 ? 0.45 : 0).lerp(COAT.dark, i === 9 ? 0.6 : 0);
    furry(joint, { shape: oval(r, r, r * 1.3), paint: ringed, detail: 6, count: 210, width: 0.0085, length: () => 0.11, flow: flow(0, -0.2, -1), lift: 0.3 });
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
  const hit = ball(group, 0.4, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.45, 0);
  hit.name = 'cat-hit';
  group.scale.setScalar(CAT_SCALE);

  const now: Pose = { ...SIT };
  let facing = 0, first = true;
  /** `width` is how wide the lowest branches reach, for the wider trees. */
  const update = (brain: CatBrain, time: number, delta: number, still: boolean, width = 0) => {
    const state = brain.state, goal = CAT_POSES[state];
    const k = still || first ? 1 : 1 - Math.exp(-7 * Math.max(delta, 0));
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * k;
    const t = still ? 0 : time;
    const walking = state === 'orbit_tree';

    const a = brain.angle;
    // a little closer in at the front, to stay above the bar along the bottom of the screen
    const r = Math.max(RADIUS, width + 0.75) - 0.35 * Math.max(0, Math.cos(a)) ** 2;
    group.position.set(Math.sin(a) * r, THREE.MathUtils.lerp(0, SNOW_Y, THREE.MathUtils.smoothstep(r, DISC - 0.1, DISC + 0.15)), Math.cos(a) * r);
    // forwards along the path, up at the tree, or else half towards whoever is looking
    const to = walking ? Math.atan2(Math.cos(a), -Math.sin(a)) : state === 'excited_look_up' ? Math.atan2(-Math.sin(a), -Math.cos(a)) + 0.9 : -0.45;
    facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * k;
    self.rotation.y = facing;
    stir.value = t;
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
    ruff.position.set(head.position.x * 0.5, head.position.y - 0.19, head.position.z * 0.7);
    ruff.scale.setScalar(0.65 + 0.35 * now.legs);
    const sitting = THREE.MathUtils.clamp(-now.lean / 0.75, 0, 1);
    haunches.forEach((hip, i) => {
      hip.position.set((i ? 1 : -1) * 0.13, now.y - 0.14, -0.12);
      hip.scale.setScalar(0.6 + 0.4 * sitting);
    });
    tongue.visible = state === 'groom_lick' && licking > 0;
    for (const eye of eyes) eye.scale.y = EYES * Math.max(0.1, now.eyes);
    const twitch = brain.poked > 0 || state === 'excited_look_up' ? Math.sin(t * 28) * 0.25 : 0;
    ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * 0.42 + (i ? twitch : 0); });

    legs.forEach((leg, i) => {
      leg.visible = now.legs > 0.05;
      const front = i < 2;
      // sitting, the hind legs fold under and their paws come forward
      const fold = front ? 1 : 1 - 0.55 * sitting;
      leg.scale.y = now.legs * fold;
      leg.position.y = HIP * Math.max(now.legs, 0.3) * fold;
      if (!front) leg.position.z = -0.17 + 0.15 * sitting;
      // lying down, the front paws reach forward
      leg.rotation.set(walking ? Math.sin(t * 8 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : front && now.legs < 0.9 ? -1.35 : 0, 0, 0);
      // one front paw comes up to the face and goes round
      if (i === 1 && now.paws > 0.05) {
        leg.position.y = HIP + now.paws * 0.22;
        leg.rotation.set(-2.3 * now.paws + washing * 0.35, 0, washing * 0.25);
      }
    });

    // a slow wave down the tail, quicker when it is pleased; it curls round away from the tree
    const flick = brain.poked > 0 || state === 'excited_look_up' ? 0.16 : 0.05, pace = flick > 0.1 ? 9 : 1.5;
    tail.position.set(0, Math.max(0.08, now.y - 0.13), -0.26);
    joints.forEach((joint, i) => joint.rotation.set(
      now.tailLift * (i < 3 ? 0.38 : 0.04),
      -now.tailCurl * 0.24 + Math.sin(t * pace - i * 0.45) * flick * (i / 9), 0));

    heart.visible = brain.poked > 0;
    if (heart.visible) {
      const risen = 1 - brain.poked / 1.8;
      heart.position.set(0, 1.18 + risen * 0.45, 0);
      (heart.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - risen) * 2);
      heart.scale.setScalar(0.9 + risen * 0.4);
    }
    first = false;
  };
  const walkBob = (walking: boolean, t: number) => (walking ? Math.sin(t * 16) * 0.012 : 0);

  /** Just above its ears, where a speech bubble goes. */
  const above = (out: THREE.Vector3) => out.set(0, head.position.y * CAT_SCALE + 0.36, 0).add(group.position);

  return { group, update, rim, above };
}
