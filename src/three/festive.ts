/**
 * The gift-shaped archetypes: snowman, snow globe, gingerbread house, sakura lanterns and gift tower.
 * Their dimensions come from lib/layout, which hangs cards just outside them. Snow and pale bodies are
 * kept matte and short of white, so the bloom pass does not wash them out.
 */
import * as THREE from 'three';
import type { Decor } from '../types';
import { GLOBE, HOUSE, SNOWBALLS, TOWER, TOP_Y, pointOnTree, radiusAt, yAt } from '../lib/layout';
import { ARCHETYPES } from '../lib/archetypes';
import { COIN_TONES, coinGeometry } from './tet';

export type Festive = 'snowman' | 'snow_globe' | 'gingerbread_house' | 'sakura_lantern' | 'gift_tower' | 'blossom_tet';
type Mat = THREE.MeshStandardMaterial;

/** The helpers of `buildArchetype`. */
export interface Kit {
  group: THREE.Group;
  mat: (color: THREE.ColorRepresentation, p?: THREE.MeshStandardMaterialParameters) => Mat;
  add: (geo: THREE.BufferGeometry, material: THREE.Material, x?: number, y?: number, z?: number, parent?: THREE.Object3D, name?: string) => THREE.Mesh;
  flat: (mesh: THREE.Mesh) => THREE.Mesh;
  /** A hand-picked body colour, if there is one. */
  body: string | undefined;
  accent: (i: number) => string;
  decor: Decor[];
  rand: () => number;
  ground: (color: string, p?: THREE.MeshStandardMaterialParameters) => THREE.Mesh;
  moving: ((time: number) => void)[];
  gifts: (make: (size: number, i: number) => THREE.Object3D, place?: (i: number) => [number, number]) => void;
  wrapOf: (i: number) => string;
  ribbon: (i: number, fallback: Mat) => Mat;
  lidOf: (parent: THREE.Object3D, y: number) => THREE.Group;
  tet: boolean;
}

/** Caps how pale a body may be, whatever was picked. */
export function softened(color: string, max = 0.74) {
  const c = new THREE.Color(color);
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  if (hsl.l > max) c.setHSL(hsl.h, hsl.s, max, THREE.SRGBColorSpace);
  return c;
}

const UP = new THREE.Vector3(0, 1, 0);

export function buildFestive(kind: Festive, kit: Kit) {
  const { group, mat, add, flat, accent, decor, rand, ground, moving, gifts, wrapOf, ribbon, lidOf, tet: isTet } = kit;
  const body = softened(kit.body ?? ARCHETYPES[kind].colors.foliage);
  const matte = (color: THREE.ColorRepresentation) => mat(color, { roughness: 0.95, metalness: 0 });
  const lamp = (color: string, strength = 0.55) => mat(color, { emissive: color, emissiveIntensity: strength, roughness: 0.5 });
  const rod = (from: THREE.Vector3, to: THREE.Vector3, r: number, material: Mat, parent: THREE.Object3D = group) => {
    const way = to.clone().sub(from);
    const m = add(new THREE.CylinderGeometry(r * 0.8, r, way.length(), 8), material, 0, 0, 0, parent);
    m.position.copy(from).addScaledVector(way, 0.5);
    m.quaternion.setFromUnitVectors(UP, way.normalize());
    return m;
  };
  /** A small ornament ball just off the surface the cards hang from. */
  const bead = (i: number, x: number, y: number, z: number, size = 0.08) => {
    if (!isTet) return add(new THREE.SphereGeometry(size, 14, 10), mat(accent(i), { roughness: 0.4, metalness: 0.45 }), x, y, z, group, 'ornament');
    // a lucky coin instead, facing out
    const coin = add(coinGeometry(size), mat(COIN_TONES[i % 2], { roughness: 0.35, metalness: 0.7 }), x, y, z, group, 'ornament');
    coin.rotation.y = Math.atan2(x, z);
    return coin;
  };
  /** Flakes or petals drifting down between `lo` and `hi`, starting over at the top. */
  const drift = (n: number, color: string, size: number, lo: number, hi: number, reach: (y: number) => number) => {
    const material = lamp(color, 0.25);
    const geo = new THREE.OctahedronGeometry(size);
    const flakes = Array.from({ length: n }, () => {
      const at = { a: rand() * Math.PI * 2, d: 0.2 + rand() * 0.75, from: rand(), speed: 0.03 + rand() * 0.04 };
      const mesh = add(geo, material);
      const place = (time: number) => {
        const k = (((at.from - time * at.speed) % 1) + 1) % 1;
        const y = lo + k * (hi - lo), r = at.d * reach(y), a = at.a + Math.sin(time * 0.6 + at.from * 9) * 0.15;
        mesh.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      };
      place(0);
      return place;
    });
    moving.push((time) => { for (const place of flakes) place(time); });
  };
  /** A wrapped box with a lid that lifts; used under the tree and as the tower's blocks. */
  const present = (w: number, h: number, wrap: Mat, tie: Mat) => {
    const box = new THREE.Group();
    add(new THREE.BoxGeometry(w, h * 0.82, w), wrap, 0, h * 0.41, 0, box);
    add(new THREE.BoxGeometry(w * 0.16, h * 0.82, w * 1.02), tie, 0, h * 0.41, 0, box);
    add(new THREE.BoxGeometry(w * 1.02, h * 0.82, w * 0.16), tie, 0, h * 0.41, 0, box);
    const lid = lidOf(box, h * 0.82);
    add(new THREE.BoxGeometry(w * 1.08, h * 0.18, w * 1.08), wrap, 0, h * 0.09, 0, lid);
    add(new THREE.BoxGeometry(w * 0.16, h * 0.2, w * 1.1), tie, 0, h * 0.09, 0, lid);
    add(new THREE.BoxGeometry(w * 1.1, h * 0.2, w * 0.16), tie, 0, h * 0.09, 0, lid);
    return box;
  };
  const bow = (size: number, material: Mat, parent: THREE.Object3D, y: number) => {
    for (const s of [-1, 1]) {
      const loop = add(new THREE.TorusGeometry(size * 0.5, size * 0.16, 8, 24), material, s * size * 0.52, y + size * 0.3, 0, parent);
      loop.scale.y = 0.65;
      loop.rotation.z = s * 0.35;
    }
    add(new THREE.SphereGeometry(size * 0.24, 12, 10), material, 0, y + size * 0.14, 0, parent);
  };
  const presents = (place?: (i: number) => [number, number]) => gifts((size, i) => {
    const box = present(size, size * 0.8, mat(wrapOf(i), { roughness: 0.45, metalness: 0.15 }), ribbon(i, mat('#d9c9a3', { roughness: 0.5 })));
    box.rotation.y = rand() * 0.8 - 0.4;
    return box;
  }, place);
  const garland = (heights: number[], color: string, out = -0.04) => {
    heights.forEach((h, i) => {
      const path = Array.from({ length: 100 }, (_, k) => {
        const a = (k / 100) * Math.PI * 2;
        const [x, y, z] = pointOnTree(kind, { h, a }, out);
        return new THREE.Vector3(x, y - Math.abs(Math.sin(a * 4 + i)) * 0.1, z);
      });
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true), 200, 0.028, 6, true), mat(color, { roughness: 0.45 }));
    });
  };

  if (kind === 'snowman') {
    const snow = matte(body);
    const coal = mat('#1c1f27', { roughness: 0.7 });
    const wool = mat(accent(0), { roughness: 0.9 });
    const bark = matte('#6b4a32');
    ground('#8d9cb8');
    SNOWBALLS.forEach(([y, r]) => add(new THREE.SphereGeometry(r, 48, 32), snow, 0, y, 0, group, 'tier'));
    const [, mid, [headY, head]] = SNOWBALLS;
    /** A point on the front of a ball. */
    const front = (ball: number[], x: number, dy: number): [number, number, number] =>
      [x, ball[0] + dy, Math.sqrt(Math.max(0, ball[1] ** 2 - x * x - dy * dy))];
    for (const x of [-0.2, 0.2]) add(new THREE.SphereGeometry(0.07, 12, 10), coal, ...front(SNOWBALLS[2], x, 0.14));
    for (let k = -2; k <= 2; k++) add(new THREE.SphereGeometry(0.035, 8, 6), coal, ...front(SNOWBALLS[2], k * 0.09, -0.24 + Math.abs(k) * 0.035));
    const nose = add(new THREE.ConeGeometry(0.09, 0.36, 16), mat('#e0701f', { roughness: 0.6 }), 0, headY - 0.04, head + 0.15);
    nose.rotation.x = Math.PI / 2;
    for (const dy of [0.32, -0.04, -0.4]) add(new THREE.SphereGeometry(0.085, 12, 10), coal, ...front(mid, 0, dy));
    // scarf, with one end hanging
    flat(add(new THREE.TorusGeometry(0.47, 0.11, 12, 40), wool, 0, headY - 0.5));
    const tail = add(new THREE.BoxGeometry(0.22, 0.72, 0.07), wool, 0.34, headY - 0.86, 0.74);
    tail.rotation.set(-0.3, 0.15, 0.12);
    // top hat
    const felt = mat('#232733', { roughness: 0.85 });
    add(new THREE.CylinderGeometry(0.56, 0.56, 0.07, 40), felt, 0, headY + 0.48);
    add(new THREE.CylinderGeometry(0.34, 0.37, 0.48, 40), felt, 0, headY + 0.73);
    add(new THREE.CylinderGeometry(0.375, 0.38, 0.1, 40), wool, 0, headY + 0.57);
    for (const s of [-1, 1]) {
      const from = new THREE.Vector3(s * 0.8, mid[0], 0), to = new THREE.Vector3(s * 1.45, mid[0] + 0.55, 0.1);
      rod(from, to, 0.055, bark);
      const elbow = from.clone().lerp(to, 0.65);
      rod(elbow, elbow.clone().add(new THREE.Vector3(s * 0.04, 0.34, 0.05)), 0.03, bark);
    }
    if (decor.includes('baubles')) {
      for (let i = 0; i < 18; i++) {
        const h = 0.04 + (i / 18) * 0.56;
        bead(i, ...pointOnTree(kind, { h, a: i * 2.39996 + 1 }, -0.08));
      }
    }
    if (decor.includes('ribbons')) garland([0.12, 0.44], accent(1));
    if (decor.includes('snowflakes')) drift(50, '#dbe8ff', 0.035, 0.1, TOP_Y + 0.4, () => 2.2);
    presents();
  } else if (kind === 'snow_globe') {
    const wood = mat(body, { roughness: 0.55 });
    const brass = mat(accent(0), { roughness: 0.35, metalness: 0.75 });
    const snow = matte('#b7c3d8');
    ground('#27324e', { roughness: 0.75 });
    add(new THREE.CylinderGeometry(1.4, 1.6, GLOBE.base, 48), wood, 0, GLOBE.base / 2, 0, group, 'tier');
    for (const [y, r] of [[0.12, 1.6], [GLOBE.base - 0.04, 1.42]]) flat(add(new THREE.TorusGeometry(r, 0.06, 10, 72), brass, 0, y));
    add(new THREE.BoxGeometry(0.8, 0.34, 0.08), brass, 0, 0.68, 1.5).rotation.x = -0.13;
    // the glass: only its lower edge is cut off, where it meets the base
    const cut = Math.acos((GLOBE.base - GLOBE.y) / GLOBE.r);
    const glass = mat('#9cc4f0', { transparent: true, opacity: 0.11, roughness: 0.08, metalness: 0.1, depthWrite: false });
    add(new THREE.SphereGeometry(GLOBE.r, 64, 40, 0, Math.PI * 2, 0, cut), glass, 0, GLOBE.y, 0, group, 'tier').renderOrder = 1;
    // a brass knob on the crown, which the topper stands on
    add(new THREE.CylinderGeometry(0.09, 0.22, 0.24, 20), brass, 0, GLOBE.y + GLOBE.r + 0.08);
    add(new THREE.SphereGeometry(0.09, 16, 12), brass, 0, GLOBE.y + GLOBE.r + 0.24);
    // two streaks of reflected light
    const shine = mat('#dcebff', { transparent: true, opacity: 0.35, emissive: '#dcebff', emissiveIntensity: 0.2, depthWrite: false });
    for (const [turn, arc] of [[2.2, 0.8], [0.5, 0.25]]) add(new THREE.TorusGeometry(GLOBE.r * 0.86, 0.018, 6, 40, arc), shine, 0, GLOBE.y, GLOBE.r * 0.46).rotation.z = turn;
    add(new THREE.CylinderGeometry(1.22, 1.3, 0.2, 48), snow, 0, GLOBE.base + 0.08);
    const floor = GLOBE.base + 0.16;
    // a tiny pine
    const green = matte('#2c6e4b');
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.3, 8), matte('#5a3b25'), -0.5, floor + 0.15, -0.15);
    for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.62 - i * 0.12, 0.66, 14), green, -0.5, floor + 0.55 + i * 0.4, -0.15);
    if (decor.includes('baubles')) {
      for (let i = 0; i < 16; i++) {
        const k = i / 16, a = i * 2.39996, r = 0.55 * (1 - k) + 0.08;
        bead(i, -0.5 + Math.sin(a) * r, floor + 0.35 + k * 1.6, -0.15 + Math.cos(a) * r, 0.055);
      }
    }
    // a tiny cabin with a lit window and door
    const cabin = new THREE.Group();
    add(new THREE.BoxGeometry(0.78, 0.6, 0.66), matte('#8a5a36'), 0, 0.3, 0, cabin);
    add(new THREE.ConeGeometry(0.66, 0.55, 4), mat(ARCHETYPES.snowman.colors.ornaments, { roughness: 0.8 }), 0, 0.87, 0, cabin).rotation.y = Math.PI / 4;
    add(new THREE.BoxGeometry(0.2, 0.32, 0.02), lamp('#ffb347'), -0.17, 0.16, 0.34, cabin);
    add(new THREE.BoxGeometry(0.2, 0.18, 0.02), lamp('#ffd27a'), 0.18, 0.35, 0.34, cabin);
    cabin.position.set(0.48, floor, 0.15);
    cabin.rotation.y = -0.3;
    group.add(cabin);
    for (const [y, r] of [[0.16, 0.17], [0.41, 0.12]]) add(new THREE.SphereGeometry(r, 18, 12), snow, -0.05, floor + y, 0.8);
    if (decor.includes('ribbons')) flat(add(new THREE.TorusGeometry(1.5, 0.07, 10, 72), mat(accent(1), { roughness: 0.45 }), 0, GLOBE.base - 0.28));
    // the snow inside always falls; the decoration only adds more
    const inside = (y: number) => Math.sqrt(Math.max(0, (GLOBE.r - 0.12) ** 2 - (y - GLOBE.y) ** 2));
    drift(decor.includes('snowflakes') ? 90 : 45, '#e3eeff', 0.028, floor, GLOBE.y + GLOBE.r - 0.2, inside);
    presents();
  } else if (kind === 'gingerbread_house') {
    const bread = matte(body);
    const icing = mat('#d8d3cc', { roughness: 0.75 });
    const candy = mat(accent(0), { roughness: 0.35 });
    const warm = lamp('#ffb347', 0.6);
    const { wallX, wallZ, eaveX, eaveZ, eave, ridge } = HOUSE;
    ground('#8d9cb8');
    const wall = new THREE.Shape();
    wall.moveTo(-wallX, 0);
    wall.lineTo(wallX, 0);
    wall.lineTo(wallX, eave + 0.1);
    wall.lineTo(0, ridge - 0.14);
    wall.lineTo(-wallX, eave + 0.1);
    add(new THREE.ExtrudeGeometry(wall, { depth: wallZ * 2, bevelEnabled: false }), bread, 0, 0, -wallZ, group, 'tier');
    const slope = Math.atan2(ridge - eave, eaveX);
    const length = Math.hypot(ridge - eave, eaveX);
    const roof = matte(body.clone().multiplyScalar(0.55));
    for (const s of [-1, 1]) {
      const slab = add(new THREE.BoxGeometry(length, 0.12, eaveZ * 2), roof, (s * eaveX) / 2, (eave + ridge) / 2, 0, group, 'tier');
      slab.rotation.z = -s * slope;
      for (const z of [-eaveZ, eaveZ]) {
        // icing along the gable, and drips along the eaves
        rod(new THREE.Vector3(s * eaveX, eave, z), new THREE.Vector3(0, ridge, z), 0.07, icing);
        for (let k = 1; k < 6; k++) add(new THREE.SphereGeometry(0.075, 10, 8), candy, s * eaveX * (1 - k / 6), eave + (ridge - eave) * (k / 6) + 0.09, z * 0.9);
      }
      for (let k = 0; k < 11; k++) {
        const len = 0.06 + rand() * 0.14;
        add(new THREE.CapsuleGeometry(0.05, len, 4, 8), icing, s * eaveX, eave - len / 2, -eaveZ + (k / 10) * eaveZ * 2, group, 'frosting');
      }
    }
    rod(new THREE.Vector3(0, ridge + 0.04, -eaveZ), new THREE.Vector3(0, ridge + 0.04, eaveZ), 0.09, icing);
    add(new THREE.BoxGeometry(0.34, 1.3, 0.34), mat('#8e3b2f', { roughness: 0.9 }), 0.7, 3.75, -0.35);
    add(new THREE.BoxGeometry(0.44, 0.13, 0.44), icing, 0.7, 4.42, -0.35);
    // the door
    add(new THREE.BoxGeometry(0.58, 0.95, 0.07), candy, 0, 0.48, wallZ);
    add(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 32, 1, false, Math.PI / 2, Math.PI), candy, 0, 0.95, wallZ).rotation.x = -Math.PI / 2;
    add(new THREE.TorusGeometry(0.31, 0.035, 8, 32, Math.PI), icing, 0, 0.95, wallZ + 0.04);
    add(new THREE.SphereGeometry(0.05, 10, 8), warm, 0.17, 0.55, wallZ + 0.07);
    /** A lit window with an icing frame and cross, facing +z of `face`. */
    const window = (face: THREE.Object3D, w: number) => {
      add(new THREE.BoxGeometry(w, w, 0.03), warm, 0, 0, 0, face);
      for (const d of [-w / 2, 0, w / 2]) {
        add(new THREE.BoxGeometry(w + 0.06, d ? 0.06 : 0.03, 0.05), icing, 0, d, 0.01, face);
        add(new THREE.BoxGeometry(d ? 0.06 : 0.03, w + 0.06, 0.05), icing, d, 0, 0.01, face);
      }
    };
    for (const [x, y, z, turn, w] of [[-0.68, 1.42, wallZ, 0, 0.44], [0.68, 1.42, wallZ, 0, 0.44], [0, 2.95, wallZ, 0, 0.5], [wallX, 1.4, 0, Math.PI / 2, 0.56], [-wallX, 1.4, 0, -Math.PI / 2, 0.56], [0, 1.4, -wallZ, Math.PI, 0.56]]) {
      const face = new THREE.Group();
      face.position.set(x, y, z);
      face.rotation.y = turn;
      group.add(face);
      window(face, w);
    }
    for (const x of [-wallX, wallX]) for (const z of [-wallZ, wallZ]) rod(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, eave, z), 0.07, icing);
    if (decor.includes('baubles')) {
      // gumdrops along the base of the walls and under the eaves
      let i = 0;
      for (const y of [0.16, 2.12]) {
        for (const x of [-0.92, -0.62, -0.32, 0.32, 0.62, 0.92]) for (const z of [-wallZ - 0.03, wallZ + 0.03]) bead(i++, x, y, z, 0.085);
      }
    }
    if (decor.includes('ribbons')) {
      // candy canes beside the door
      for (const s of [-1, 1]) {
        const path = new THREE.CatmullRomCurve3([[0.46, 0], [0.46, 0.55], [0.46, 1], [0.54, 1.13], [0.63, 1.02]].map(([x, y]) => new THREE.Vector3(s * x, y, wallZ + 0.1)));
        add(new THREE.TubeGeometry(path, 40, 0.05, 8), candy);
        for (let k = 1; k < 7; k++) flat(add(new THREE.TorusGeometry(0.052, 0.016, 6, 16), icing, s * 0.46, k * 0.14, wallZ + 0.1));
      }
    }
    if (decor.includes('snowflakes')) drift(50, '#dbe8ff', 0.035, 0.1, TOP_Y + 0.4, () => 2.2);
    // on the doorstep, either side of the path
    presents((i) => [(i < 3 ? -1 : 1) * (0.5 + (i < 3 ? 2 - i : i - 3) * 0.46), 1.62 - (i % 3 === 1 ? 0 : 0.14)]);
  } else if (kind === 'sakura_lantern' || kind === 'blossom_tet') {
    const tet = kind === 'blossom_tet';
    const bark = matte('#5f4033');
    const blossoms = [0, -0.07, 0.06].map((l) => mat(softened(`#${body.clone().offsetHSL(0, 0, l).getHexString()}`, 0.78), { roughness: 0.9, flatShading: true, side: THREE.DoubleSide }));
    const gold = mat('#c89b3c', { roughness: 0.4, metalness: 0.7 });
    ground(tet ? '#7d4a42' : '#6d6a74');
    add(new THREE.CylinderGeometry(0.62, 0.48, 0.4, 32), mat(tet ? '#9c1f28' : '#3d4560', { roughness: tet ? 0.3 : 0.6 }), 0, 0.2);
    flat(add(new THREE.TorusGeometry(0.62, 0.04, 8, 48), gold, 0, 0.4));
    const trunk = new THREE.CatmullRomCurve3([[0, 0.35, 0], [-0.32, 1.35, 0.04], [0.08, 2.45, -0.06], [0.16, 3.4, 0.02], [0, 4.45, 0]].map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(trunk, 60, 0.14, 10), bark);
    // mai and đào open five petals; the sakura is seen as soft clumps
    const petals = new THREE.Shape();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, r = 0.55 + 0.75 * Math.abs(Math.sin(a * 2.5));
      petals[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const flower = tet ? new THREE.ShapeGeometry(petals) : new THREE.IcosahedronGeometry(1, 0);
    const heart = tet ? { geo: new THREE.SphereGeometry(1, 8, 6), mat: mat('#c2560c', { roughness: 0.7 }) } : null;
    const cluster = (centre: THREE.Vector3, r: number) => {
      const puff = new THREE.Group();
      puff.name = 'tier';
      for (let k = 0; k < 48; k++) {
        const y = 1 - ((k + 0.5) / 48) * 2, ring = Math.sqrt(1 - y * y), a = k * 2.39996;
        const d = r * (0.55 + rand() * 0.4);
        const bloom = add(flower, blossoms[k % 3], centre.x + Math.sin(a) * ring * d, centre.y + y * d * 0.6, centre.z + Math.cos(a) * ring * d, puff);
        bloom.scale.setScalar(r * (0.11 + rand() * 0.08));
        if (heart) {
          // each blossom faces out of its cluster
          const out = bloom.position.clone().sub(centre).normalize();
          bloom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
          add(heart.geo, heart.mat, bloom.position.x + out.x * 0.01, bloom.position.y + out.y * 0.01, bloom.position.z + out.z * 0.01, puff).scale.setScalar(bloom.scale.x * 0.28);
        }
      }
      group.add(puff);
    };
    cluster(new THREE.Vector3(0, TOP_Y - 0.45, 0), 0.55);
    cluster(new THREE.Vector3(0, 3.55, 0), 0.75);
    // boughs, each ending in blossom
    ([[2.5, 0.95, 0.3, 0.68], [2.95, 0.95, 2.4, 0.66], [2.75, 0.9, 4.5, 0.64], [3.55, 0.8, 1.35, 0.56], [3.75, 0.72, 3.5, 0.54], [3.9, 0.68, 5.55, 0.52]] as const).forEach(([y, d, a, r]) => {
      const tip = new THREE.Vector3(Math.sin(a) * d, y, Math.cos(a) * d);
      rod(trunk.getPoint((y - 0.9) / 4.1), tip, 0.06, bark);
      cluster(tip, r);
    });
    // lanterns below the blossom
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.55, y = i % 2 ? 1.75 : 2.05, d = i % 2 ? 0.82 : 1.08;
      const lantern = new THREE.Group();
      lantern.position.set(Math.sin(a) * d, y + 0.55, Math.cos(a) * d);
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.36, 4), bark, 0, -0.18, 0, lantern);
      add(new THREE.SphereGeometry(tet ? 0.19 : 0.17, 18, 14), lamp(accent(tet ? 0 : i % 2), tet ? 0.35 : 0.55), 0, -0.55, 0, lantern).scale.y = tet ? 1 : 1.2;
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), gold, 0, -0.55 + s * 0.21, 0, lantern);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), gold, 0, -0.85, 0, lantern);
      group.add(lantern);
      moving.push((time) => { lantern.rotation.z = Math.sin(time * 1.1 + i * 1.7) * 0.07; });
      rod(trunk.getPoint((y - 0.1) / 4.1), lantern.position, 0.028, bark);
    }
    if (decor.includes('baubles')) {
      for (let i = 0; i < 20; i++) {
        const h = 0.34 + (i / 20) * 0.52;
        bead(i, ...pointOnTree(kind, { h, a: i * 2.39996 + 1 }, -0.1), 0.065);
      }
    }
    if (decor.includes('ribbons')) {
      // wishing ribbons tied among the boughs
      for (let i = 0; i < 12; i++) {
        const h = 0.34 + (i % 4) * 0.1, a = i * 2.39996;
        const r = radiusAt(kind, h) - 0.3;
        const tag = add(new THREE.BoxGeometry(0.08, 0.34, 0.012), mat(accent(i + 1), { roughness: 0.6 }), Math.sin(a) * r, yAt(h) - 0.2, Math.cos(a) * r);
        tag.rotation.set(0, a, Math.sin(i) * 0.2, 'YXZ');
      }
    }
    if (decor.includes('snowflakes')) drift(55, tet ? `#${body.getHexString()}` : '#ffd9e4', 0.038, 0.08, 4.2, () => 2);
    // lì xì stand as close in as under a pine, so the front ones are not lost behind the footer
    presents(tet ? (i) => {
      const a = -1.15 + i * 0.47 + (i > 2 ? 0.2 : -0.2);
      return [Math.sin(a) * 1.35, Math.cos(a) * 1.35];
    } : undefined);
  } else {
    ground('#80596f');
    const paper = isTet ? ['#b50f22', '#c8202e', '#a30d1f', '#c8202e'] : [body, softened(accent(0)), softened(accent(1)), softened(accent(2))];
    const tie = mat(isTet ? COIN_TONES[0] : '#d9c9a3', { roughness: 0.45, metalness: isTet ? 0.6 : 0.25 });
    TOWER.forEach((b, i) => {
      const block = present(b.half * 2, b.height, mat(paper[i], { roughness: 0.5, metalness: 0.1 }), tie);
      block.name = 'tier';
      block.position.set(b.x, b.y, 0);
      block.rotation.set(0, b.yaw, b.tilt, 'ZYX');
      // these lids stay shut: only the boxes under the tree open
      block.getObjectByName('lid')!.name = '';
      if (decor.includes('ribbons') && !isTet) bow(0.26, tie, block, b.height);
      if (decor.includes('baubles') && !isTet) {
        // polka dots on the wrapping
        for (const s of [-1, 1]) {
          for (const x of [-0.6, 0.6]) {
            const u = x * b.half, y = b.height * (s > 0 ? 0.28 : 0.58);
            for (const [px, pz] of [[u, b.half], [u, -b.half], [b.half, u], [-b.half, u]]) {
              add(new THREE.SphereGeometry(0.07, 12, 8), mat(accent(i + 1 + (s > 0 ? 1 : 0)), { roughness: 0.4, metalness: 0.3 }), px, y, pz, block, 'ornament');
            }
          }
        }
      }
      group.add(block);
    });
    const top = TOWER[TOWER.length - 1];
    const crown = new THREE.Group();
    crown.position.set(top.x, top.y + top.height, 0);
    crown.rotation.z = top.tilt;
    bow(0.5, mat(accent(0), { roughness: 0.4, metalness: 0.2 }), crown, 0);
    group.add(crown);
    if (decor.includes('snowflakes')) drift(50, '#fff0c8', 0.035, 0.1, TOP_Y + 0.4, () => 2.2);
    presents();
  }
}
