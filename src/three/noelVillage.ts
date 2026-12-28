/**
 * The Noel village: a town packed wall to wall on four snowy terraces that climb away from the tree, with a
 * clock tower among the roofs. The plan is plain data, apart from the drawing of it.
 *
 * Everything is merged into a few meshes per slice of the circle, coloured by vertex, so the slices out of
 * view cost nothing and a slice that comes between a zoomed-out camera and the tree can be put away.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { halo, painted, place, random } from './scenery';

export interface House {
  row: number;
  x: number; y: number; z: number; turn: number; scale: number;
  storeys: 1 | 2;
  width: number; depth: number;
  /** How steep the roof is, as rise over half the span. */
  pitch: number;
  /** A gable end toward the tree, or the long eave. */
  facing: 'gable' | 'eave';
  style: 'timber' | 'shop' | 'porch' | 'dormer' | 'bay';
  wall: number;
  brick: boolean;
  chimney: -1 | 0 | 1;
}

/** The terraces, nearest first: how far out, and how high. */
export const ROWS = [{ r: 17, y: -0.14 }, { r: 22.5, y: 1.3 }, { r: 28, y: 2.8 }, { r: 34, y: 4.2 }];
/** Beyond this the camera is outside the first row, and the houses on its side must get out of the way. */
export const INSIDE = 14.5;
export const SECTORS = 8;

/** The height of the snow, in level terraces with short banks between them. */
export function terrace(x: number, z: number) {
  const r = Math.hypot(x, z);
  let y = ROWS[0].y;
  for (let i = 1; i < ROWS.length; i++) y += (ROWS[i].y - ROWS[i - 1].y) * THREE.MathUtils.smoothstep(r, ROWS[i].r - 3.2, ROWS[i].r - 1.6);
  return y;
}

/**
 * Where the houses stand. Every row runs the whole way round with each house pressed into its neighbours.
 * A weak device goes without the third row.
 */
export function villagePlan(lite = false): House[] {
  const rand = random(23);
  const styles = ['timber', 'dormer', 'shop', 'bay', 'porch'] as const;
  return ROWS.flatMap(({ r, y }, row) => {
    if (lite && row === 2) return [];
    const scale = [1.2, 1.2, 1.25, 1.3][row];
    const round = Math.PI * 2 * r;
    const houses: House[] = [];
    let covered = 0;
    // more than enough to go round, so they are squeezed together
    while (covered < round * 1.07) {
      const i = houses.length;
      const house: House = {
        row, y, x: 0, z: 0, turn: 0,
        scale: scale * (0.93 + rand() * 0.14),
        // cottages in front, with taller houses among them; townhouses behind
        storeys: (row === 0 ? i % 3 === 1 : (i + row) % 3 !== 0) ? 2 : 1,
        width: 2.1 + rand() * 0.9, depth: 1.7 + rand() * 0.5,
        pitch: 0.72 + ((i + row) % 3) * 0.19 + rand() * 0.1,
        facing: (i + row) % 2 ? 'gable' : 'eave',
        style: styles[(i + row * 2) % styles.length],
        wall: (i * 3 + row) % 6,
        brick: (i + row) % 4 === 1,
        chimney: ([1, 0, -1] as const)[(i + row) % 3],
      };
      houses.push(house);
      covered += house.width * house.scale;
    }
    const squeeze = round / covered;
    // begins beside the line of sight, so the seam is never straight behind the tree
    let along = row * 0.9;
    houses.forEach((h, k) => {
      const span = h.width * h.scale * squeeze;
      const a = Math.PI + (along + span / 2) / r;
      along += span;
      // stepped back and forth, so the row never reads as a fence
      const out = r + (k % 2 ? 0.45 : -0.15) + rand() * 0.2;
      h.x = Math.sin(a) * out;
      h.z = Math.cos(a) * out;
      h.turn = a + Math.PI + (rand() - 0.5) * 0.14;
    });
    return houses;
  });
}

/** Where the clock tower stands: behind the third row, to the left of the tree as the camera starts. */
export const TOWER = { angle: Math.PI + 0.27, r: 31 };

/** Pale rough plaster or brickwork, to multiply with a colour. */
const surface = (kind: 'plaster' | 'brick') => {
  const rand = random(kind.length * 97);
  const t = painted(64, 64, (ctx) => {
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
  });
  return t ?? null;
};

/** Panes of lamplight in a wooden frame. */
const panes = () => painted(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 42, 4, 32, 32, 46);
  g.addColorStop(0, '#fff6cf');
  g.addColorStop(0.6, '#ffc766');
  g.addColorStop(1, '#e88a38');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#6a3c2c';
  for (const x of [0, 30, 59]) ctx.fillRect(x, 0, 5, 64);
  for (const y of [0, 30, 59]) ctx.fillRect(0, y, 64, 5);
}) ?? null;

const clockFace = () => painted(64, 64, (ctx) => {
  ctx.fillStyle = '#6a3c38';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#fff1cc';
  ctx.beginPath();
  ctx.arc(32, 32, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a3440';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // nearly midnight
  ctx.moveTo(32, 9); ctx.lineTo(32, 32); ctx.lineTo(22, 17);
  ctx.stroke();
  for (let i = 0; i < 12; i++) ctx.fillRect(31 + Math.sin((i * Math.PI) / 6) * 23, 31 - Math.cos((i * Math.PI) / 6) * 23, 3, 3);
}) ?? null;

/** A triangle `w` wide and `rise` high, `depth` deep. */
function prism(w: number, rise: number, depth: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, rise);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

type Kind = 'solid' | 'brick' | 'glass' | 'bulb';

export function buildNoelTown(lite = false) {
  const rand = random(31);
  const plan = villagePlan(lite);
  const group = new THREE.Group();

  const white = (map: THREE.Texture | null) => new THREE.MeshStandardMaterial({ vertexColors: true, map, emissive: '#7a4a66', emissiveIntensity: 0.16, roughness: 0.95 });
  const glass = panes();
  const materials: Record<Kind, THREE.Material> = {
    solid: white(surface('plaster')),
    brick: white(surface('brick')),
    glass: new THREE.MeshBasicMaterial({ vertexColors: true, map: glass }),
    bulb: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  const glow = halo();
  const sectors = Array.from({ length: SECTORS }, () => ({ parts: new Map<Kind, THREE.BufferGeometry[]>(), glows: [] as number[] }));
  let slice = sectors[0];
  const sectorOf = (x: number, z: number) => sectors[Math.floor(((Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * SECTORS) % SECTORS];

  const colour = new THREE.Color();
  const put = (kind: Kind, tone: string, geo: THREE.BufferGeometry, at: THREE.Matrix4) => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    if (flat !== geo) geo.dispose();
    flat.applyMatrix4(at);
    colour.set(tone);
    const colors = new Float32Array(flat.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colour.toArray(colors, i);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (slice.parts.get(kind) ?? slice.parts.set(kind, []).get(kind)!).push(flat);
  };

  const SNOW = '#f7f2fd', TIMBER = '#5c3530', STONE = '#9a8796', PINE = '#4f7268';
  const WALLS = ['#f0d3b4', '#d8795f', '#e9b98c', '#c6a3bd', '#f3e2c8', '#b9695f'];
  const EAVES = ['#6d5282', '#8a4650', '#55618a'];
  const LAMPS = ['#ffffff', '#f4e2c4', '#cfae8c'];
  const BULBS = ['#ffd58a', '#fff0c4', '#ffb46a'];
  const chimneys: THREE.Vector3[] = [];

  const bulbAt = (p: THREE.Vector3, tone: string, size = 0.06) => put('bulb', tone, new THREE.OctahedronGeometry(size), place(p.x, p.y, p.z));
  /** A sagging string of bulbs. */
  const string = (from: THREE.Vector3, to: THREE.Vector3, n: number) => {
    const sag = Math.min(0.45, from.distanceTo(to) * 0.16);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const p = from.clone().lerp(to, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      bulbAt(p, BULBS[k % BULBS.length]);
    }
  };
  const pine = (x: number, y: number, z: number, s: number) => {
    const at = place(x, y, z, rand() * 3, s);
    for (const [py, rad] of [[0.6, 0.62], [1.15, 0.47], [1.65, 0.3]]) {
      put('solid', PINE, new THREE.ConeGeometry(rad, 0.9, 7), at.clone().multiply(place(0, py, 0)));
      put('solid', SNOW, new THREE.ConeGeometry(rad * 0.66, 0.5, 7), at.clone().multiply(place(0, py + 0.22, 0)));
    }
  };

  /** The end of the last house's eave in each row, for the string of lights to carry on from. */
  const tied: (THREE.Vector3 | undefined)[] = [];
  const first: (THREE.Vector3 | undefined)[] = [];

  plan.forEach((h, index) => {
    slice = sectorOf(h.x, h.z);
    const at = place(h.x, h.y, h.z, h.turn, h.scale);
    const back = h.row === 3, fine = h.row < 2 && !lite;
    const part = (tone: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0, tilt = 0, kind: Kind = 'solid') => {
      const m = place(x, y, z, turn);
      if (tilt) m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
      put(kind, tone, geo, at.clone().multiply(m));
    };
    const box = (tone: string, w: number, hh: number, d: number, x: number, y: number, z: number, tilt = 0) => part(tone, new THREE.BoxGeometry(w, hh, d), x, y, z, 0, tilt);
    const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(at);
    const window_ = (x: number, y: number, z: number, w = 0.34, hh = 0.42) => {
      if (!back) box(TIMBER, w + 0.09, hh + 0.09, 0.05, x, y, z);
      part(LAMPS[Math.floor(rand() * LAMPS.length)], new THREE.PlaneGeometry(w, hh), x, y, z + 0.03, 0, 0, 'glass');
      if (fine) box(SNOW, w + 0.14, 0.06, 0.11, x, y - hh / 2 - 0.07, z + 0.05);
      if (h.row < 2) slice.glows.push(...point(x, y, z + 0.15).toArray());
    };

    const { width: w, depth: d } = h;
    const floor = 1.15, upper = h.storeys === 2 ? 0.95 : 0;
    const top = floor + upper;
    const wall = WALLS[h.wall], above = WALLS[(h.wall + 2) % WALLS.length];
    const gableFront = h.facing === 'gable';
    const span = gableFront ? w : d, length = gableFront ? d : w;
    const rise = (span / 2) * h.pitch;
    const front = d / 2;

    // walls, on a plinth deep enough to meet the bank below
    box(STONE, w + 0.08, 0.5, d + 0.08, 0, -0.18, 0);
    part(wall, new THREE.BoxGeometry(w, floor, d), 0, floor / 2, 0, 0, 0, h.brick ? 'brick' : 'solid');
    if (upper) {
      box(TIMBER, w + 0.1, 0.09, d + 0.1, 0, floor, 0);
      part(above, new THREE.BoxGeometry(w + 0.04, upper, d + 0.04), 0, floor + upper / 2, 0);
    }

    // the roof: two slopes heavy with snow, over a coloured eave
    const turn = gableFront ? 0 : Math.PI / 2;
    const angle = Math.atan(h.pitch), run = span / 2 + 0.22, slope = run / Math.cos(angle);
    for (const side of [-1, 1]) {
      for (const [tone, thick, extra, lift, size] of [[EAVES[h.wall % 3], 0.09, 0.24, 0.03, slope], [SNOW, 0.14, 0.3, 0.13, slope * 0.9]] as const) {
        const mid = side * (size / 2) * Math.cos(angle);
        part(tone, new THREE.BoxGeometry(size, thick, length + extra), mid * Math.cos(turn), top + rise - (size / 2) * Math.sin(angle) + lift, -mid * Math.sin(turn), turn, -side * angle);
      }
    }
    if (!back) part(SNOW, new THREE.CylinderGeometry(0.1, 0.1, length + 0.3, 5).rotateX(Math.PI / 2), 0, top + rise + 0.15, 0, turn);
    part(upper ? above : wall, prism(span, rise, length - 0.02), 0, top, 0, turn);

    // the front: windows, then what makes each house its own
    const zf = front + 0.02;
    if (upper) for (const s of [-1, 1]) window_(s * w * 0.24, floor + upper * 0.5, zf + 0.02);
    if (gableFront) window_(0, top + rise * 0.34, zf, 0.26, 0.26);
    const door = h.style === 'bay' || h.style === 'shop' ? -w * 0.27 : 0;
    box(TIMBER, 0.38, 0.72, 0.04, door, 0.36, zf);
    if (fine) {
      for (const s of [-1, 1]) box(STONE, 0.08, 0.82, 0.13, door + s * 0.24, 0.41, front + 0.06);
      box(STONE, 0.56, 0.08, 0.13, door, 0.84, front + 0.06);
      part(PINE, new THREE.TorusGeometry(0.11, 0.035, 5, 10), door, 0.5, zf + 0.04);
    }
    if (h.style === 'shop') {
      // a wide bay of glass under a striped awning
      window_(w * 0.18, 0.5, zf, w * 0.48, 0.52);
      for (let i = 0; i < 6; i++) box(i % 2 ? SNOW : '#c4485a', w * 0.095, 0.05, 0.4, w * 0.18 + (i - 2.5) * w * 0.095, 0.98, front + 0.17, 0);
    } else if (h.style === 'bay') {
      const bw = w * 0.44, bx = w * 0.25;
      box(wall, bw, floor, 0.45, bx, floor / 2, front + 0.18);
      part(wall, prism(bw, bw * 0.45, 0.45), bx, floor, front + 0.18);
      for (const s of [-1, 1]) box(SNOW, bw * 0.72, 0.09, 0.6, bx + s * bw * 0.27, floor + bw * 0.24, front + 0.18, -s * Math.atan(0.9));
      window_(bx, 0.62, front + 0.42, 0.36, 0.46);
    } else {
      for (const s of [-1, 1]) window_(s * w * 0.31, 0.6, zf);
    }
    if (h.style === 'porch') {
      box(EAVES[h.wall % 3], w * 0.96, 0.07, 0.55, 0, 1.02, front + 0.27);
      box(SNOW, w * 0.98, 0.1, 0.5, 0, 1.1, front + 0.25);
      for (const s of [-1, -0.36, 0.36, 1]) box(TIMBER, 0.05, 1, 0.05, s * w * 0.45, 0.5, front + 0.5);
      if (fine) for (const s of [-1, 1]) box(TIMBER, w * 0.28, 0.05, 0.04, s * w * 0.3, 0.32, front + 0.5);
    }
    if (h.style === 'timber' && !back) {
      // beams across the face and braces in the gable
      const y = upper ? floor + upper * 0.5 : floor * 0.9;
      for (const x of [-1, 0, 1]) box(TIMBER, 0.07, upper || 0.3, 0.05, x * w * 0.47, y, zf + 0.02);
      if (upper) for (const s of [-1, 1]) box(TIMBER, 0.06, upper * 1.15, 0.05, s * w * 0.405, y, zf + 0.02, s * 0.6);
      box(TIMBER, w + 0.04, 0.07, 0.05, 0, top, zf + 0.03);
      if (gableFront) for (const s of [-1, 1]) box(TIMBER, 0.06, rise * 0.8, 0.05, s * w * 0.2, top + rise * 0.3, zf + 0.02, s * 0.55);
    }
    if (h.style === 'dormer' && !back) {
      if (gableFront) window_(0, floor * 0.6 + upper, zf + 0.04, 0.26, 0.34);
      else {
        const y = top + rise * 0.3;
        box(above, 0.5, 0.4, 0.5, 0, y + 0.1, front - 0.12);
        for (const s of [-1, 1]) box(SNOW, 0.4, 0.09, 0.6, s * 0.15, y + 0.38, front - 0.12, -s * 0.6);
        window_(0, y + 0.1, front + 0.14, 0.26, 0.24);
      }
    }
    if (h.chimney && !back) {
      const cx = h.chimney * w * 0.28, cz = -d * 0.15, cy = top + rise;
      part(STONE, new THREE.BoxGeometry(0.25, 0.75, 0.25), cx, cy, cz, 0, 0, 'brick');
      box(SNOW, 0.33, 0.09, 0.33, cx, cy + 0.41, cz);
      // smoke from every few of the near chimneys is plenty
      if (h.row < 2 && index % 4 === 0) chimneys.push(point(cx, cy + 0.55, cz));
    }
    if (fine) part(SNOW, new THREE.SphereGeometry(0.36, 7, 4).scale(1.4, 0.4, 0.8), (rand() < 0.5 ? -1 : 1) * w * 0.45, 0, front + 0.12);

    // lights run from eave to eave without a break
    if (h.row < 3) {
      const eave = gableFront ? top - 0.02 : top - 0.12;
      const ends = [point(-w / 2, eave, front + 0.3), point(w / 2, eave, front + 0.3)];
      // the row runs from the viewer's left to right, which is +x of each house
      if (tied[h.row]) string(tied[h.row]!, ends[0], 2);
      else first[h.row] = ends[0];
      string(ends[0], ends[1], fine ? 7 : 4);
      tied[h.row] = ends[1];
    }

    // a pine tucked into the nook beside the house, now and then
    if (index % 3 === 0) {
      const nook = point(w * 0.52, 0, h.row ? front - 0.5 : front + 0.35);
      pine(nook.x, h.y, nook.z, (h.row ? 1.5 : 0.85) * (0.85 + rand() * 0.35));
    }
    // and a street lamp before the front row
    if (h.row === 0 && index % 4 === 2) {
      const lamp = point(-w * 0.5, 0, front + 1);
      put('solid', '#43344e', new THREE.CylinderGeometry(0.045, 0.07, 1.9, 5), place(lamp.x, h.y + 0.95, lamp.z));
      put('solid', '#43344e', new THREE.ConeGeometry(0.2, 0.18, 4), place(lamp.x, h.y + 2.22, lamp.z));
      put('glass', '#ffffff', new THREE.BoxGeometry(0.22, 0.28, 0.22), place(lamp.x, h.y + 2, lamp.z));
      slice.glows.push(lamp.x, h.y + 2, lamp.z);
    }
  });
  tied.forEach((end, row) => { if (end && first[row]) { slice = sectorOf(end.x, end.z); string(end, first[row]!, 2); } });

  // the clock tower
  {
    const x = Math.sin(TOWER.angle) * TOWER.r, z = Math.cos(TOWER.angle) * TOWER.r, y = terrace(x, z);
    slice = sectorOf(x, z);
    const at = place(x, y, z, TOWER.angle + Math.PI, 1.05);
    const part = (tone: string, geo: THREE.BufferGeometry, py: number, pz = 0, kind: Kind = 'solid', px = 0) => put(kind, tone, geo, at.clone().multiply(place(px, py, pz)));
    part('#c9806a', new THREE.BoxGeometry(1.7, 4.4, 1.7), 2.2, 0, 'brick');
    for (const py of [2.6, 4.4]) part(SNOW, new THREE.BoxGeometry(2, 0.18, 2), py);
    part('#e9cdb0', new THREE.BoxGeometry(1.5, 1.4, 1.5), 5.15);
    for (const px of [-0.35, 0.35]) part('#ffffff', new THREE.PlaneGeometry(0.34, 0.6), 3.5, 0.87, 'glass', px);
    part(SNOW, new THREE.BoxGeometry(1.85, 0.16, 1.85), 5.9);
    part('#8a4650', new THREE.ConeGeometry(1.25, 2.1, 4).rotateY(Math.PI / 4), 7);
    part(SNOW, new THREE.ConeGeometry(0.8, 1.2, 4).rotateY(Math.PI / 4), 7.55);
    part('#d9a95a', new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), 8.4);
    bulbAt(new THREE.Vector3(0, 8.9, 0).applyMatrix4(at), '#fff0c4', 0.14);
    const face = clockFace();
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial(face ? { map: face } : { color: '#fff1cc' }));
    clock.position.set(0, 5.15, 0.77).applyMatrix4(at);
    clock.rotation.y = TOWER.angle + Math.PI;
    clock.scale.setScalar(1.05);
    clock.name = 'clock';
    group.add(clock);
  }

  const slices = sectors.map(({ parts, glows }, i) => {
    const holder = new THREE.Group();
    holder.name = 'village-slice';
    holder.userData.angle = ((i + 0.5) / SECTORS) * Math.PI * 2;
    for (const [kind, list] of parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[kind]);
      holder.add(mesh);
      for (const geo of list) geo.dispose();
    }
    if (glow && glows.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
      holder.add(new THREE.Points(geo, new THREE.PointsMaterial({ map: glow, color: '#ffae52', size: 1.15, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })));
    }
    group.add(holder);
    return holder;
  });

  return {
    group,
    chimneys,
    plan,
    /** Puts away the slices that stand between a zoomed-out camera and the tree. */
    view(camera: THREE.Vector3) {
      const outside = Math.hypot(camera.x, camera.z) > INSIDE;
      const facing = Math.atan2(camera.x, camera.z);
      for (const s of slices) {
        const off = Math.atan2(Math.sin(s.userData.angle - facing), Math.cos(s.userData.angle - facing));
        s.visible = !outside || Math.abs(off) > 0.95;
      }
    },
  };
}
