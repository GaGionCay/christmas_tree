/**
 * The lunar town: tiled courtyard houses of one and two storeys, gates in their walls, open pavilions and
 * two watchtowers, hung with lanterns, with blossom trees in the nooks. The plan is plain data, apart from
 * the drawing of it.
 */
import * as THREE from 'three';
import type { Occasion } from '../types';
import { occasionLook } from '../lib/occasion';
import { painted, place, random } from './scenery';
import { createSlices, packRows, surface, terrace, tinted } from './townKit';

export interface Building {
  kind: 'house' | 'gate' | 'pavilion';
  row: number;
  x: number; y: number; z: number; turn: number; scale: number;
  storeys: 1 | 2;
  width: number; depth: number;
  /** A roof whose ridge runs toward the tree, showing its end. */
  turned: boolean;
  /** A veranda with a railing about the upper floor. */
  balcony: boolean;
  wall: number;
}

/** Where everything stands, and what each is like. */
export function lunarPlan(lite = false): Building[] {
  const rand = random(41);
  return packRows(rand, lite, (i, row) => {
    const kind: Building['kind'] = row < 2 && i % 6 === 3 ? 'gate' : i % 9 === 7 ? 'pavilion' : 'house';
    const storeys = ((row === 0 ? i % 3 === 1 : (i + row) % 3 !== 0) ? 2 : 1) as 1 | 2;
    return {
      kind, storeys,
      scale: [1.15, 1.15, 1.2, 1.25][row] * (0.93 + rand() * 0.14),
      width: (kind === 'pavilion' ? 1.9 : 2.3) + rand() * 0.8, depth: 1.7 + rand() * 0.5,
      turned: (i + row) % 4 === 2,
      balcony: storeys === 2 && (i + row) % 2 === 0,
      wall: (i * 2 + row) % 3,
    };
  });
}

/** The two watchtowers, one each side of the tree as the camera starts. */
export const TOWERS = [{ angle: Math.PI + 0.62, r: 25.5 }, { angle: Math.PI - 0.66, r: 25.5 }];

type Point = [number, number, number];

/** A surface from rows of points. */
function sheet(rows: number, cols: number, at: (u: number, v: number) => Point) {
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    position.push(...at(i / cols, j / rows));
    uv.push(i / cols, j / rows);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A hipped roof `w` by `d` at the eaves and `h` high: it sweeps concavely up to a short ridge, and its
 * corners turn up. Returns the four tiled slopes and the trim that follows the eave.
 */
export function curvedRoof(w: number, d: number, h: number, rows = 4, cols = 8) {
  const corners: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const slopes: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [];
  corners.forEach(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % 4];
    const at = (u: number, v: number): Point => {
      const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
      const in_ = 1 - (1 - v) ** 1.5;
      const lift = h * 0.34 * (1 - v) ** 3 * Math.abs(u * 2 - 1) ** 3;
      return [x * (w / 2 + (w * 0.2 - w / 2) * in_) * (1 + lift * 0.12), h * v ** 1.45 + lift, z * (d / 2) * (1 - in_ * 0.96) * (1 + lift * 0.12)];
    };
    slopes.push(sheet(rows, cols, at));
    trim.push(sheet(1, cols, (u, v) => { const [x, y, z] = at(u, 0); return [x, y - 0.09 + v * 0.1, z]; }));
  });
  return { slopes, trim };
}

/** Slate that pales toward the ridge and in patches, where a little snow or moonlight lies. */
function dusted(geo: THREE.BufferGeometry, slate: THREE.Color, pale: THREE.Color, rand: () => number) {
  const uv = geo.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < uv.count; i++) c.copy(slate).lerp(pale, Math.min(1, uv.getY(i) ** 2 * 0.6 + (rand() < 0.12 ? 0.35 : 0))).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Rows of rounded tiles. */
const tiles = () => {
  const t = painted(64, 64, (ctx) => {
    for (let x = 0; x < 64; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, '#77727c');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#77727c');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, 64);
    }
    ctx.fillStyle = 'rgba(40,20,40,0.3)';
    for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 64, 2);
  });
  if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); }
  return t ?? null;
};

/** Lamplight behind a paper screen in a wooden lattice. */
const lattice = () => painted(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 38, 4, 32, 32, 46);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.55, '#ffce70');
  g.addColorStop(1, '#e58a3c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#5c2c24';
  for (const x of [0, 19, 41, 60]) ctx.fillRect(x, 0, 4, 64);
  for (const y of [0, 20, 41, 60]) ctx.fillRect(0, y, 64, 3);
}) ?? null;

type Kind = 'solid' | 'tile' | 'glass' | 'bulb';

export function buildLunarTown(occasion: Occasion, lite = false) {
  const { scenery } = occasionLook(occasion);
  const rand = random(43);
  const plan = lunarPlan(lite);
  const group = new THREE.Group();
  const slices = createSlices<Kind, 'window' | 'lantern'>({
    solid: tinted(surface('plaster')),
    tile: tinted(tiles(), { side: THREE.DoubleSide, roughness: 0.8 }),
    glass: new THREE.MeshBasicMaterial({ vertexColors: true, map: lattice() }),
    bulb: new THREE.MeshBasicMaterial({ vertexColors: true }),
  }, {
    window: { color: '#ffb052', size: 1.15, opacity: 0.3 },
    lantern: { color: occasion === 'tet' ? '#ff5a2c' : '#ffa030', size: 1.25, opacity: 0.55 },
  });
  const { put } = slices;

  const slate = new THREE.Color(scenery.roof), pale = new THREE.Color('#b9a9c8');
  const WALLS = ['#e8c9b0', '#c98d78', '#d9b9a0'], WOOD = '#6a3430', DARK = '#3d2230', STONE = '#8d7688';
  const EAVE = occasion === 'tet' ? '#9a3038' : '#b98a3c';
  const LAMPS = ['#ffffff', '#f2dcb8', '#c9a37c'];
  const BULBS = ['#ffd58a', '#fff0c4', '#ffb46a'];
  const BLOSSOM = ['#e8648c', '#ff96ae', '#c94a78'];

  const string = (from: THREE.Vector3, to: THREE.Vector3, n: number) => {
    const sag = Math.min(0.45, from.distanceTo(to) * 0.16);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const p = from.clone().lerp(to, t);
      put('bulb', BULBS[k % BULBS.length], new THREE.OctahedronGeometry(0.06), place(p.x, p.y - Math.sin(t * Math.PI) * sag, p.z));
    }
  };
  const blossom = (x: number, y: number, z: number, s: number) => {
    const at = place(x, y, z, rand() * 6, s);
    put('solid', DARK, new THREE.CylinderGeometry(0.06, 0.11, 1.1, 5), at.clone().multiply(place(0, 0.55, 0)));
    // many small puffs with gaps between them, so it reads as blossom rather than a boulder
    for (const [px, py, pz, r] of [[0, 1.5, 0.05, 0.3], [0.42, 1.25, 0.1, 0.22], [-0.4, 1.3, -0.05, 0.24], [0.12, 1.92, 0, 0.21], [-0.22, 1.02, 0.28, 0.17], [0.34, 1.68, 0.12, 0.19], [-0.34, 1.72, 0.08, 0.18], [0.62, 1.05, 0, 0.14], [-0.62, 1.55, 0, 0.13]]) {
      put('solid', BLOSSOM[Math.floor(rand() * BLOSSOM.length)], new THREE.IcosahedronGeometry(r, 0), at.clone().multiply(place(px, py, pz)));
    }
  };

  /** Drawing tools for something standing at `at`. */
  const builder = (at: THREE.Matrix4) => {
    const part = (tone: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0, kind: Kind = 'solid') => put(kind, tone, geo, at.clone().multiply(place(x, y, z, turn)));
    const box = (tone: string, w: number, h: number, d: number, x: number, y: number, z: number) => part(tone, new THREE.BoxGeometry(w, h, d), x, y, z);
    const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(at);
    return {
      part, box, point,
      /** A tiled roof. `detail` falls with distance: 2 near, 1 behind, 0 for those the haze will swallow. */
      roof(w: number, d: number, h: number, y: number, turned: boolean, detail: number) {
        const turn = turned ? Math.PI / 2 : 0;
        const [across, along] = turned ? [d, w] : [w, d];
        const { slopes, trim } = curvedRoof(across, along, h, detail === 2 ? 3 : 2, [3, 4, 6][detail]);
        for (const geo of slopes) part('#ffffff', dusted(geo, slate, pale, rand), 0, y, 0, turn, 'tile');
        for (const geo of trim) { if (detail) part(EAVE, geo, 0, y, 0, turn); else geo.dispose(); }
        part(scenery.trim, new THREE.BoxGeometry(across * 0.42, 0.11, 0.13), 0, y + h, 0, turn);
        if (detail === 2) for (const s of [-1, 1]) part(scenery.trim, new THREE.ConeGeometry(0.09, 0.24, 4), s * across * 0.21 * Math.cos(turn), y + h + 0.14, -s * across * 0.21 * Math.sin(turn));
      },
      window(x: number, y: number, z: number, w: number, h: number, near: boolean) {
        if (near) box(WOOD, w + 0.09, h + 0.09, 0.05, x, y, z);
        part(LAMPS[Math.floor(rand() * LAMPS.length)], new THREE.PlaneGeometry(w, h), x, y, z + 0.03, 0, 'glass');
        if (near) slices.glow('window', point(x, y, z + 0.15));
      },
      /** A paper lantern on a cord, capped in gold. */
      lantern(x: number, y: number, z: number) {
        box(DARK, 0.02, 0.18, 0.02, x, y - 0.09, z);
        part('#ff5236', new THREE.SphereGeometry(0.16, 6, 4).scale(1, 0.85, 1), x, y - 0.3, z, 0, 'bulb');
        for (const cy of [-0.165, -0.435]) box(scenery.trim, 0.13, 0.05, 0.13, x, y + cy, z);
        slices.glow('lantern', point(x, y - 0.3, z + 0.1));
      },
    };
  };

  /** The end of the last building's string in each row, for the next to carry on from. */
  const tied: (THREE.Vector3 | undefined)[] = [];
  const first: (THREE.Vector3 | undefined)[] = [];

  plan.forEach((b, index) => {
    slices.at(b.x, b.z);
    const at = place(b.x, b.y, b.z, b.turn, b.scale);
    const { part, box, point, roof, window, lantern } = builder(at);
    const near = b.row < 2 && !lite, detail = near ? 2 : b.row < 3 ? 1 : 0;
    const { width: w, depth: d } = b;
    const front = d / 2, wall = WALLS[b.wall];
    let eave = 1.3;

    // on a plinth deep enough to meet the bank below
    box(STONE, w + 0.14, 0.55, d + 0.14, 0, -0.2, 0);

    if (b.kind === 'gate') {
      // a courtyard wall capped with tiles, and a taller roof over its round-headed doorway
      for (const s of [-1, 1]) {
        box(wall, w * 0.32, 1.15, 0.3, s * w * 0.34, 0.6, 0.3);
        box(scenery.roof, w * 0.34, 0.12, 0.5, s * w * 0.34, 1.23, 0.3);
        box(WOOD, 0.16, 1.55, 0.42, s * 0.5, 0.78, 0.3);
      }
      part(DARK, new THREE.CircleGeometry(0.42, 10, 0, Math.PI), 0, 0.95, 0.32);
      box(DARK, 0.84, 0.95, 0.04, 0, 0.47, 0.3);
      for (const s of [-1, 1]) box('#a5333a', 0.36, 0.86, 0.05, s * 0.21, 0.45, 0.34);
      box(wall, 1.2, 0.3, 0.3, 0, 1.53, 0.3);
      roof(1.9, 1.1, 0.55, 1.66, false, detail);
      for (const s of [-1, 1]) lantern(s * 0.72, 1.66, 0.75);
      // and the tops of the trees in the yard behind
      const yard = point(w * 0.15, 0, -0.9);
      blossom(yard.x, b.y, yard.z, 1.5);
      eave = 1.25;
    } else if (b.kind === 'pavilion') {
      // open on all sides, under two roofs
      box(STONE, w, 0.22, d, 0, 0.11, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('#a5333a', 0.12, 1.5, 0.12, sx * w * 0.4, 0.95, sz * d * 0.38);
      for (const sz of [-1, 1]) box(WOOD, w * 0.82, 0.07, 0.07, 0, 0.62, sz * d * 0.38);
      roof(w + 0.9, d + 0.8, 0.55, 1.7, false, detail);
      box(wall, w * 0.5, 0.6, d * 0.5, 0, 2.3, 0);
      window(0, 2.3, d * 0.25 + 0.02, 0.4, 0.32, near);
      roof(w * 0.5 + 0.9, d * 0.5 + 0.8, 0.8, 2.6, false, detail);
      if (detail) for (const s of [-1, 1]) lantern(s * w * 0.4, 1.72, front + 0.2);
      eave = 1.68;
    } else {
      const upper = b.storeys === 2 ? 0.95 : 0;
      part(wall, new THREE.BoxGeometry(w, 1.15, d), 0, 0.6, 0);
      for (const s of [-1, 1]) box(WOOD, 0.11, 1.15, 0.11, s * w * 0.5, 0.6, front);
      box(WOOD, w + 0.06, 0.09, d + 0.06, 0, 1.15, 0);
      // a door set back in its frame, up two stone steps
      box(DARK, 0.42, 0.78, 0.04, 0, 0.47, front + 0.02);
      if (near) {
        for (const s of [-1, 1]) box(WOOD, 0.08, 0.88, 0.13, s * 0.26, 0.52, front + 0.05);
        box(WOOD, 0.62, 0.09, 0.13, 0, 0.94, front + 0.05);
        box(STONE, 0.66, 0.08, 0.24, 0, 0.1, front + 0.18);
        box(STONE, 0.8, 0.07, 0.4, 0, 0.03, front + 0.24);
      }
      for (const s of [-1, 1]) window(s * w * 0.31, 0.66, front + 0.02, w * 0.22, 0.52, near);
      if (upper) {
        // a skirt of tiles between the floors
        roof(w + 0.7, d + 0.7, 0.34, 1.18, false, detail);
        box(wall, w * 0.82, upper, d * 0.8, 0, 1.2 + upper / 2, 0);
        for (const s of [-1, 0, 1]) window(s * w * 0.24, 1.72, d * 0.4 + 0.02, w * 0.17, 0.44, near);
        if (b.balcony) {
          box(WOOD, w * 0.9, 0.07, 0.34, 0, 1.45, d * 0.4 + 0.17);
          box(WOOD, w * 0.9, 0.05, 0.05, 0, 1.72, d * 0.4 + 0.33);
          if (near) for (let k = -2; k <= 2; k++) box(WOOD, 0.04, 0.27, 0.04, (k / 2) * w * 0.44, 1.58, d * 0.4 + 0.33);
        }
      }
      const top = 1.18 + upper;
      roof(w * (upper ? 0.82 : 1) + 1, d * (upper ? 0.8 : 1) + 0.9, b.turned ? 0.95 : 0.75, top, b.turned, detail);
      if (near) for (const s of [-1, 1]) lantern(s * w * 0.46, upper ? 1.2 : top, front + 0.38);
      eave = 1.14;
    }

    // lights strung from building to building
    if (b.row < 3) {
      const ends = [point(-w / 2, eave, front + 0.45), point(w / 2, eave, front + 0.45)];
      if (tied[b.row]) string(tied[b.row]!, ends[0], 3);
      else first[b.row] = ends[0];
      if (index % 2 === 0) string(ends[0], ends[1], near ? 6 : 4);
      tied[b.row] = ends[1];
    }

    // blossom in the nook beside, now and then
    if (index % 4 === 1) {
      const nook = point(w * 0.54, 0, b.row ? front - 0.5 : front + 0.3);
      blossom(nook.x, b.y, nook.z, (b.row ? 1.35 : 0.8) * (0.85 + rand() * 0.35));
    }
    // and a street lamp before the front row
    if (b.row === 0 && index % 5 === 2) {
      const lamp = point(-w * 0.5, 0, front + 1.1);
      put('solid', DARK, new THREE.CylinderGeometry(0.045, 0.07, 1.8, 5), place(lamp.x, b.y + 0.9, lamp.z));
      put('solid', DARK, new THREE.ConeGeometry(0.24, 0.18, 4), place(lamp.x, b.y + 2.12, lamp.z));
      put('glass', '#ffffff', new THREE.BoxGeometry(0.22, 0.26, 0.22), place(lamp.x, b.y + 1.9, lamp.z));
      slices.glow('window', new THREE.Vector3(lamp.x, b.y + 1.9, lamp.z));
    }
  });
  tied.forEach((end, row) => { if (end && first[row]) { slices.at(end.x, end.z); string(end, first[row]!, 3); } });

  // the watchtowers: three storeys, each with its own roof
  for (const { angle, r } of TOWERS) {
    const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
    slices.at(x, z);
    const { box, roof, window, lantern } = builder(place(x, terrace(x, z), z, angle + Math.PI, 1.15));
    box(STONE, 2.7, 1.2, 2.7, 0, 0.4, 0);
    [2.2, 1.8, 1.4].forEach((size, i) => {
      const y = 1 + i * 1.5;
      box(WALLS[i % 3], size, 1.1, size, 0, y + 0.55, 0);
      box(WOOD, size + 0.3, 0.08, size + 0.3, 0, y + 0.08, 0);
      for (const s of [-1, 1]) window(s * size * 0.22, y + 0.55, size / 2 + 0.02, size * 0.24, 0.5, true);
      roof(size + 1.3, size + 1.3, i === 2 ? 0.95 : 0.45, y + 1.08, false, 2);
      for (const s of [-1, 1]) lantern(s * size * 0.62, y + 1.08, size * 0.62);
    });
  }

  return { group, plan, view: slices.finish(group) };
}
