/** The cat in 3D: a longhaired tabby, posed from its state and eased from one pose to the next. */
import * as THREE from 'three';
import type { CatBrain, CatState } from '../lib/cat';
import { COAT, furMaterial, paintBody, paintHead, paintRuff, paintTrunk, type Paint, type Shape, type Strands } from './catFur';
import { bump, earGeometry, makeHeart, oval, petKit, showHeart, showHearts, towardViewer } from './petKit';
import { snowHeight } from './petKit';

/** How far from the trunk it walks: clear of the lowest branches, the lanterns and the other sleeper. */
export const RADIUS = 2.87;
/** Grown: the size of the whole model. */
export const CAT_SCALE = 1.7;
/** Licking pate: the height of it the eating pose is made for, and how far the head draws back to let the tongue reach. */
const LAP = { y: 0.007, z: 0.0418 };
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
  // flat to the snow, chin out, tail low
  stalk: { ...SIT, lean: 0.06, y: 0.25, length: 1.55, headY: 0.4, headZ: 0.47, legs: 0.68, tailLift: 0.05, tailCurl: 0.1 },
  pounce: { ...SIT, lean: -0.3, y: 0.4, length: 1.6, headY: 0.62, headZ: 0.46, tailLift: 1.2, tailCurl: 0.2 },
  bat: { ...SIT, lean: 0.12, y: 0.29, length: 1.5, headY: 0.43, headZ: 0.45, nod: 0.3, legs: 0.82, tailLift: 0.9, tailCurl: 0.5 },
  // sitting up, chin raised, a paw asking
  beg: { ...SIT, headY: 0.76, nod: -0.35, tilt: 0.28, paws: 0.5, tailLift: 0.9, tailCurl: 0.6 },
  // crouched with its mouth down in the bowl
  eat: { ...SIT, lean: 0.14, y: 0.22, length: 1.4, headY: 0.154, headZ: 0.45, nod: 0.6, legs: 0.5, tailLift: 0.25, tailCurl: 0.8, eyes: 0.7 },
  lick: { ...SIT, nod: -0.05, eyes: 0.35 },
  // looking up at whoever is there, head on one side
  ask: { ...SIT, headY: 0.75, nod: -0.22, tilt: 0.3, tailLift: 0.7 },
  // eyes shut, chin lifted to the hand
  stroked: { ...SIT, headY: 0.74, nod: -0.18, eyes: 0.08, tailLift: 0.8, tailCurl: 0.7 },
  // no, thank you: chin up and eyes nearly shut
  refuse: { ...SIT, headY: 0.75, nod: -0.3, tilt: -0.12, eyes: 0.2 },
};
/** How far from the trunk it keeps at that angle: a little closer in at the front, to stay above the bar along the bottom of the screen. */
export const catRadius = (angle: number, width: number) => Math.max(RADIUS, width + 0.75) - 0.35 * Math.max(0, Math.cos(angle)) ** 2;

/** Warm edge light for each season: enough to lift the outline, short of the bloom. */
export const CAT_RIM = { noel: '#6e5230', tet: '#5c3814' } as const;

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

/** Pale yellow-green (#cdba55), amber (#b8943c) about the pupil. Fed in deeper, so the filmic tone curve brings them out so. */
function ringed(geo: THREE.BufferGeometry, radius: number) {
  const at = geo.getAttribute('position'), amber = new THREE.Color(IRIS.heart), pale = new THREE.Color(IRIS.outer), rim = new THREE.Color(IRIS.rim), c = new THREE.Color();
  const color: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const out = Math.hypot(at.getX(i), at.getY(i)) / radius;
    c.copy(amber).lerp(pale, THREE.MathUtils.smoothstep(out, 0.15, 0.6)).lerp(rim, THREE.MathUtils.smoothstep(out, 0.8, 0.98));
    color.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
}
const IRIS = { heart: '#a98330', outer: '#bba63c', rim: '#6d6a2a' };

/**
 * A fold's ear: a short wall standing on the head, and over its crease a flap to a point, forward and down.
 * `u` runs across it from -1 to 1; `v` from its foot to the crease, and for the flap from crease to tip.
 */
const CREASE = 0.022, REACH = 0.06, DROP = 0.012;
const wall = (u: number, v: number, z: number, out: THREE.Vector3) =>
  out.set(u * THREE.MathUtils.lerp(0.064, 0.058, v), v * CREASE + 0.008 * v * (1 - u * u), z - 0.012 * (1 - u * u));
const flap = (u: number, v: number, lift: number, out: THREE.Vector3) => out.set(
  u * 0.058 * (1 - v ** 1.4),
  CREASE + 0.008 * (1 - u * u) * (1 - v) + 0.009 * Math.sin(v * Math.PI) - DROP * v + lift,
  REACH * Math.sin((v * Math.PI) / 2) - 0.012 * (1 - u * u) * (1 - v));
/** A sheet of the ear, laid where `shape` puts it. */
function sheet(shape: (u: number, v: number, out: THREE.Vector3) => THREE.Vector3, paint: (u: number, v: number, out: THREE.Color) => void) {
  // drawn flat first, one unit high, so that each corner says where it belongs
  const across: number[] = [];
  const geo = earGeometry(1, 1, 0, (u, v, out) => { across.push(u, v); paint(u, v, out); });
  const at = geo.getAttribute('position'), to = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    shape(across[i * 2], across[i * 2 + 1], to);
    at.setXYZ(i, to.x, to.y, to.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCat() {
  const { mat: fur, soft, rim, time: stir } = furMaterial();
  const solid = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const liner = solid('#1c1512', 0.5);
  // the warm lamps turn a truer pink to orange, so it is mixed rosier
  const nose = solid('#ab7b80', 0.8);
  const noseEdge = solid('#3b2622', 0.7);
  const pink = solid('#d9918c', 0.8);
  // unlit, so the amber stays amber whatever lamps the season brings
  const iris = new THREE.MeshBasicMaterial({ vertexColors: true });
  const pupil = solid('#000000', 0.35);
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const line = (color: string, opacity: number) => new THREE.LineBasicMaterial({ color, opacity, transparent: opacity < 1 });
  const whisker = line('#ede6d8', 0.5);
  const mouth = line('#3a2a24', 1);
  const { mesh, ball, strands, furry, strokes } = petKit(fur, soft);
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

  // a thin collar, lying on the fur under the chin, with a little bell
  const round = (a: number) => new THREE.Vector3(Math.sin(a) * 0.168, 0.062 - 0.035 * Math.max(0, Math.cos(a)) ** 2, Math.cos(a) * (Math.cos(a) > 0 ? 0.158 : 0.105));
  const loop = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => round((i / 16) * Math.PI * 2)), true);
  mesh(ruff, new THREE.TubeGeometry(loop, 32, 0.0055, 5, true), solid('#6f3d36', 0.7));
  const gold = new THREE.MeshStandardMaterial({ color: '#e8b43f', metalness: 0.55, roughness: 0.3, emissive: '#5a3a08' });
  const bell = new THREE.Group();
  bell.name = 'cat-bell';
  mesh(bell, new THREE.TorusGeometry(0.008, 0.0025, 6, 12), gold, 0, 0.001, 0);
  mesh(bell, new THREE.SphereGeometry(0.019, 12, 9), gold, 0, -0.022, 0);
  mesh(bell, new THREE.BoxGeometry(0.025, 0.0035, 0.0035), liner, 0, -0.029, 0.017);
  mesh(bell, new THREE.SphereGeometry(0.0045, 6, 4), liner, 0, -0.029, 0.017);
  bell.position.copy(round(0)).z += 0.02;
  ruff.add(bell);
  // and a pale blue flower beside it, five round petals on one flat piece
  const petals = new THREE.Shape(Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2, r = 0.022 * (0.45 + 0.55 * Math.abs(Math.cos(a * 2.5)));
    return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
  }));
  const charm = new THREE.Group();
  charm.name = 'cat-charm';
  mesh(charm, new THREE.ShapeGeometry(petals), new THREE.MeshStandardMaterial({ color: '#93c6ee', emissive: '#1d4468', roughness: 0.45, side: THREE.DoubleSide }));
  mesh(charm, new THREE.SphereGeometry(0.0055, 6, 4), solid('#f4f1e6', 0.5), 0, 0, 0.003);
  charm.position.copy(round(0.34)).add(new THREE.Vector3(0.004, -0.02, 0.022));
  charm.rotation.y = 0.3;
  ruff.add(charm);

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
  const tongue = mesh(head, new THREE.SphereGeometry(0.025, 8, 6).scale(0.6, 0.18, 1), pink, 0, chin.y - 0.004, chin.z - 0.008);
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

  const hollow = COAT.base.clone().lerp(new THREE.Color('#a99089'), 0.55);
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    // pinkish tan in the hollow, all but hidden under the flap
    mesh(ear, sheet((u, v, out) => wall(u, v, 0, out), (u, v, out) => out.copy(hollow).lerp(COAT.base, THREE.MathUtils.smoothstep(Math.abs(u), 0.4, 0.9))), fur);
    mesh(ear, sheet((u, v, out) => wall(u, v, -0.014, out), (_, v, out) => out.copy(COAT.base).lerp(COAT.ash, 0.3 * v)), fur);
    // the flap, which shows its furred back: the head's own gray and silver, darker at the point
    mesh(ear, sheet((u, v, out) => flap(u, v, 0, out), (u, v, out) => out.copy(COAT.base).lerp(COAT.ash, 0.35 * (1 - Math.abs(u))).lerp(COAT.dark, 0.65 * THREE.MathUtils.smoothstep(v, 0.6, 1))), fur);
    const hair = (shape: Shape, paint: Paint, o: Pick<Strands, 'count' | 'flow' | 'width'> & { long: number }) => {
      for (const see of [false, true]) {
        strands(ear, { ...o, shape, paint, length: () => o.long, soft: see, seed: see ? 3 : 0, lift: 0.04, droop: 0.12 });
      }
    };
    // striped and silvered like the head, long enough to run into it
    const coat: Paint = (n, out) => out.copy(COAT.base).lerp(COAT.ash, THREE.MathUtils.smoothstep(Math.sin(n.x * 31 + n.z * 23), -0.2, 0.8) * 0.8).lerp(COAT.dark, THREE.MathUtils.smoothstep(Math.sin(n.x * 13 + 2), 0.55, 0.95));
    const scratch = new THREE.Vector3();
    hair((n, out) => out.copy(flap(n.x * 1.06, 0.5 + n.y * 0.5, 0.001, scratch)), coat, { count: 90, width: 0.007, long: 0.024, flow: (n, out) => out.set(n.x * 0.5, -0.45, 0.9) });
    hair((n, out) => out.copy(wall(n.x * 1.08, 0.5 + n.y * 0.5, -0.014, scratch)), coat, { count: 36, width: 0.008, long: 0.026, flow: (n, out) => out.set(n.x * 0.8, 0.2, 0.5) });
    hair((n, out) => out.set(n.x * 0.064, n.y * 0.012, -0.008 + n.z * 0.026), coat, { count: 30, width: 0.009, long: 0.028, flow: (n, out) => out.set(n.x, 0.3, 0.7) });
    ear.position.set(s * 0.088, 0.083, 0.012);
    ear.rotation.set(0.28, s * 0.28, 0);
    head.add(ear);
    return ear;
  });
  head.scale.setScalar(HEAD);
  self.add(head);

  const paintLeg: Paint = (p, out) => out.copy(COAT.base).lerp(COAT.tan, 0.55 * THREE.MathUtils.smoothstep(p.z, -0.1, 0.8) * THREE.MathUtils.smoothstep(Math.sin(p.y * 5 + p.x * 4), -0.4, 0.6))
    .lerp(COAT.dark, THREE.MathUtils.smoothstep(Math.sin(p.y * 22 + p.x * 3), 0.15, 0.65) * 0.96);
  const paintPaw: Paint = (p, out) => paintLeg(p, out).lerp(COAT.tan, 0.35 * THREE.MathUtils.smoothstep(p.z, 0.4, 0.95));
  const feet: THREE.Object3D[] = [];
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
    feet.push(paw);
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

  const hearts = [0, 1, 2].map(() => makeHeart(group));
  const heart = makeHeart(group);

  // a finger-sized target
  const hit = ball(group, 0.4, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.45, 0);
  hit.name = 'cat-hit';
  group.scale.setScalar(CAT_SCALE);

  const now: Pose = { ...SIT };
  let facing = 0, aloof = 0, first = true;
  /** How far it is bent to its bowl, and where the last bite had its mouth. */
  let atBowl = 0, bite: { dip: number; x: number; z: number; y?: number } = { dip: 0, x: 0, z: 0 };
  /** `width` is how wide the lowest branches reach, for the wider trees; `size` shrinks it on phones. */
  const update = (brain: CatBrain, time: number, delta: number, still: boolean, width = 0, size = 1) => {
    group.scale.setScalar(CAT_SCALE * size);
    const state = brain.state, goal = CAT_POSES[state];
    const k = still || first ? 1 : 1 - Math.exp(-7 * Math.max(delta, 0));
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += ((key === 'tailLift' && brain.crowded ? Math.max(goal[key], 1.1) : goal[key]) - now[key]) * k;
    const t = still ? 0 : time;
    const creeping = state === 'stalk', walking = state === 'orbit_tree' || creeping;
    const playing = brain.game?.active || !!brain.act;
    const batting = state === 'bat';

    const a = brain.angle;
    // it comes back in slowly, so that going home it is past the dog before it does
    aloof += ((brain.act?.out ?? 0) - aloof) * (brain.act || still ? k : 1 - Math.exp(-1.2 * Math.max(delta, 0)));
    const r = catRadius(a, width) + aloof;
    group.position.set(Math.sin(a) * r, snowHeight(r), Math.cos(a) * r);
    // forwards along the path, up at the tree, or else half towards whoever is looking
    const along = Math.atan2(Math.cos(a), -Math.sin(a)) + (brain.heading < 0 ? Math.PI : 0);
    // batting, it turns a little to whoever is looking
    const to = brain.act?.face !== undefined ? brain.act.face : batting ? towardViewer(along, a)
      : walking || state === 'pounce' ? along : state === 'excited_look_up' ? Math.atan2(-Math.sin(a), -Math.cos(a)) + 0.9 : -0.45;
    facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * k;
    self.rotation.y = facing;
    stir.value = t;
    // over the dog it goes high and stays up; onto the yarn it only hops
    const over = brain.leap ?? null;
    const hop = brain.act ? brain.act.lift : Math.sin(Math.min(1, (brain.game?.t ?? 0) / 0.6) * Math.PI);
    const rise = over !== null ? 1 - over ** 4 : state === 'pounce' ? hop : 0;
    // however high it goes, its legs stretch only so far
    const leap = Math.min(1, rise);
    self.position.y = state === 'excited_look_up' ? Math.abs(Math.sin(t * 7)) * 0.07 : rise * (over !== null ? 0.72 : 0.3);

    const breathe = 1 + Math.sin(t * (state === 'curled_sleep' ? 1.3 : 2.2)) * 0.03;
    body.position.y = now.y;
    body.rotation.x = now.lean;
    body.scale.set(now.round, now.round * breathe, now.length);
    rim.set(CAT_RIM[brain.theme]);
    const licking = state === 'groom_lick' ? Math.sin(t * 9) : 0;
    const washing = now.paws * Math.sin(t * 5);
    head.position.set(now.headX, now.headY + licking * 0.02 + walkBob(walking, t), now.headZ);
    head.rotation.set(now.nod + licking * 0.12 + washing * 0.1, now.turn, now.tilt);
    // at the bowl its head comes down with each bite, on the very piece it takes
    // eased in and out, so that the head never jumps as a meal begins or ends
    const eating = state === 'eat', dip = eating ? brain.act!.t : 0;
    if (eating) bite = { dip, ...brain.act!.aim! };
    atBowl = still || first ? Number(eating) : atBowl + (Number(eating) - atBowl) * k;
    // pate it licks: the head stays just clear of it, and follows it down as it goes
    const lapping = bite.y !== undefined;
    head.position.x += (bite.x / CAT_SCALE) * atBowl;
    head.position.y += ((1 - bite.dip) * 0.09 + (lapping ? (bite.y! - LAP.y) / CAT_SCALE : 0)) * atBowl;
    head.position.z += (bite.z / CAT_SCALE - (lapping ? LAP.z : 0)) * atBowl;
    // the collar stays on the chest, under the chin, and flattens as the cat curls up
    // held clear of the bowl while it eats
    ruff.position.set(head.position.x * 0.5, THREE.MathUtils.lerp(head.position.y - 0.19, 0.14, atBowl), head.position.z * (0.7 - 0.25 * atBowl));
    ruff.scale.setScalar(0.65 + 0.35 * now.legs);
    const sitting = THREE.MathUtils.clamp(-now.lean / 0.75, 0, 1);
    haunches.forEach((hip, i) => {
      hip.position.set((i ? 1 : -1) * 0.13, now.y - 0.14, -0.12);
      hip.scale.setScalar(0.6 + 0.4 * sitting);
    });
    const lips = state === 'lick' ? Math.sin(t * 7) : 0;
    tongue.visible = (state === 'groom_lick' && licking > 0) || state === 'lick' || dip > (lapping ? 0.2 : 0.6);
    // at pate it comes right out, broad and curved down to the food
    const out = lapping && eating ? dip : 0;
    tongue.scale.set(1 + 0.6 * out, 1, 1 + 0.45 * out);
    tongue.rotation.x = 0.12 * out;
    // round the lips after a meal
    tongue.position.x = lips * 0.022;
    tongue.position.y = chin.y - 0.004 + Math.abs(lips) * 0.012 - 0.004 * out;
    tongue.position.z = chin.z - 0.008 + 0.012 * out;
    // asking, it shuts its eyes slowly now and then, as cats do to those they like
    const blink = state === 'ask' && !still ? THREE.MathUtils.smoothstep(Math.sin((brain.act!.t / 2.6) * Math.PI * 2), 0.35, 0.95) : state === 'ask' ? 0.5 : 0;
    for (const eye of eyes) eye.scale.y = EYES * Math.max(0.1, now.eyes * (1 - blink));
    // under a hand its head leans into it, and on the best spot the chin goes right up
    if (state === 'stroked') {
      const lean = brain.act?.warmth ?? 0, to = brain.act?.nudge ?? { x: 0, y: 0 };
      const rock = still ? 0 : Math.sin(t * 3.2) * 0.012;
      head.position.x += (still ? 0 : to.x * 0.05 * lean) + rock * lean;
      head.position.y += still ? 0 : to.y * 0.035 * lean;
      head.rotation.z += (still ? 0 : -to.x * 0.28 * lean) + rock * 2;
      if (brain.act?.bliss) head.rotation.x -= 0.24;
    }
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
      const pace = creeping ? 5 : 8, reach = creeping ? 0.3 : 0.55;
      leg.rotation.set(walking ? Math.sin(t * pace + (i === 0 || i === 3 ? 0 : Math.PI)) * reach : front && !batting && now.legs < 0.9 ? -1.35 : 0, 0, 0);
      // swipes, a paw at a time; in the air all four reach out
      if (batting && front) leg.rotation.x = -Math.max(0, Math.sin(t * 6 + i * Math.PI)) * 1.3;
      if (leap) leg.rotation.x = (front ? -1.2 : 0.9) * leap;
      // one front paw comes up to the face and goes round
      if (i === 1 && now.paws > 0.05) {
        leg.position.y = HIP + now.paws * 0.22;
        leg.rotation.set(-2.3 * now.paws + washing * 0.35, 0, washing * 0.25);
      }
    });

    // a slow wave down the tail, quicker when it is pleased; it curls round away from the tree
    const flick = brain.poked > 0 || state === 'excited_look_up' || brain.act?.bliss ? 0.16 : 0.05, pace = flick > 0.1 ? 9 : 1.5;
    tail.position.set(0, Math.max(0.08, now.y - 0.13), -0.26);
    joints.forEach((joint, i) => joint.rotation.set(
      now.tailLift * (i < 3 ? 0.38 : 0.04),
      -now.tailCurl * 0.24 + Math.sin(t * pace - i * 0.45) * flick * (i / 9), 0));

    showHeart(heart, brain.poked, 1.18);
    // stroked, her shut eyes are not to be hidden behind them
    showHearts(hearts, !!brain.act?.love, t, facing, state === 'stroked' ? 1.02 : 0.62);
    first = false;
  };
  const walkBob = (walking: boolean, t: number) => (walking ? Math.sin(t * 16) * 0.012 : 0);

  /** Just above its ears, where a speech bubble goes. */
  const above = (out: THREE.Vector3) => out.set(0, head.position.y * group.scale.x + 0.36, 0).add(group.position);

  const spot = new THREE.Vector3();
  /** How it stands just now, for the prints it leaves. */
  const gait = () => ({
    x: group.position.x, z: group.position.z, facing: self.rotation.y, lift: self.position.y * group.scale.x, standing: now.legs > 0.6,
    feet: feet.map((paw) => {
      paw.updateWorldMatrix(true, false);
      spot.setFromMatrixPosition(paw.matrixWorld);
      return { x: spot.x, z: spot.z };
    }),
  });

  /** Where its mouth is, in the scene. */
  const mouthAt = (out: THREE.Vector3) => { group.updateWorldMatrix(true, true); return head.localToWorld(out.set(0, -0.066, 0.135)); };

  /** The end of its tongue, which is what meets the pate. */
  const tongueTip = (out: THREE.Vector3) => { group.updateWorldMatrix(true, true); return tongue.localToWorld(out.set(0, 0, 0.025)); };

  /** A point on its head or body, in the scene. */
  const touch = (part: 'head' | 'body', at: [number, number, number], out: THREE.Vector3) => {
    group.updateWorldMatrix(true, true);
    return (part === 'head' ? head : self).localToWorld(out.set(...at));
  };

  return { group, update, rim, above, gait, mouth: mouthAt, tongueTip, touch };
}
