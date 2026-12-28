/**
 * The Noel village: cottages huddled in small clusters on the snowbanks, one and two storeys, no two
 * neighbours alike. The plan is plain data, apart from the drawing of it.
 */
import * as THREE from 'three';
import { groundAt, halo, painted, place, random, type Put } from './scenery';

export interface House {
  /** Which huddle it belongs to. */
  cluster: number;
  x: number; z: number; turn: number; scale: number;
  storeys: 1 | 2;
  width: number; depth: number;
  /** How steep the roof is, as rise over half the span. */
  pitch: number;
  /** A gable end toward the tree, or the long eave. */
  facing: 'gable' | 'eave';
  accent: 'dormer' | 'bay' | 'porch';
  wall: number; roof: number;
  chimney: -1 | 0 | 1;
}

/**
 * Where the houses stand. Angles count from straight behind the tree, positive to the left of the starting
 * view. Every house stands beyond the furthest the camera zooms.
 */
export function villagePlan(lite = false): House[] {
  const rand = random(23);
  // angle of the cluster, its radius, its scale, houses in it
  const clusters: [number, number, number, number][] = [
    [0.57, 23.5, 1.28, 3], [-0.57, 23.5, 1.28, 3], [0.14, 31, 0.9, 3], [-0.2, 33, 0.85, 2],
    [1.45, 24, 1.05, 3], [-1.45, 24, 1.05, 3], [2.3, 23.5, 1.05, 3], [-2.3, 23.5, 1.05, 3], [3.14, 25, 1, 3],
  ];
  const accents = ['dormer', 'bay', 'porch'] as const;
  const houses: House[] = [];
  clusters.forEach(([centre, radius, scale, size], cluster) => {
    const count = lite ? Math.min(size, 2) : size;
    const row = Array.from({ length: count }, () => {
      const i = houses.length + 0;
      const house = {
        cluster,
        // neighbours differ in height, roof, accent and colour
        storeys: (((cluster + i) % 2) + 1) as 1 | 2,
        width: 1.9 + rand() * 0.9, depth: 1.6 + rand() * 0.6,
        pitch: 0.7 + (i % 3) * 0.17 + rand() * 0.1,
        facing: (i % 2 ? 'gable' : 'eave') as House['facing'],
        accent: accents[i % 3],
        wall: i % 4, roof: (i + cluster) % 3,
        chimney: ([1, -1, 1, 0] as const)[i % 4],
        scale: scale * (0.94 + rand() * 0.12),
        x: 0, z: 0, turn: 0,
      };
      houses.push(house);
      return house;
    });
    // shoulder to shoulder, stepping back and forth so the row never reads as a fence
    const span = row.map((h) => (h.width + 0.55) * h.scale);
    let along = -span.reduce((a, b) => a + b, 0) / 2;
    row.forEach((h, k) => {
      const a = Math.PI + centre - (along + span[k] / 2) / radius;
      along += span[k];
      const r = radius + (k % 2 ? 1.5 : 0) + rand() * 0.4;
      h.x = Math.sin(a) * r;
      h.z = Math.cos(a) * r;
      h.turn = a + Math.PI + (rand() - 0.5) * 0.4;
    });
  });
  return houses;
}

/** A picture of rough plaster, brick or boards, pale enough to take any wall colour. */
const surface = (kind: 'plaster' | 'brick' | 'timber') => {
  const rand = random(kind.length * 97);
  const t = painted(64, 64, (ctx) => {
    ctx.fillStyle = '#f2eeee';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(90,60,70,0.12)' : 'rgba(255,255,255,0.3)';
      ctx.fillRect(rand() * 64, rand() * 64, 2, 2);
    }
    ctx.fillStyle = 'rgba(80,45,55,0.3)';
    if (kind === 'brick') for (let y = 0; y < 64; y += 8) {
      ctx.fillRect(0, y, 64, 1);
      for (let x = (y / 8) % 2 ? 8 : 0; x < 64; x += 16) ctx.fillRect(x, y, 1, 8);
    }
    if (kind === 'timber') for (let x = 0; x < 64; x += 9) ctx.fillRect(x, 0, 1.5, 64);
  });
  return t ?? null;
};

/** Four or six panes of lamplight, brightest low in the middle. */
const panes = () => painted(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 42, 4, 32, 32, 46);
  g.addColorStop(0, '#fff6cf');
  g.addColorStop(0.6, '#ffce74');
  g.addColorStop(1, '#e6913f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#6a4030';
  for (const x of [0, 30, 60]) ctx.fillRect(x, 0, 4, 64);
  for (const y of [0, 20, 40, 60]) ctx.fillRect(0, y, 64, 3);
}) ?? null;

/** A gable: the triangle of wall under two roof slopes, `w` wide, `rise` high, `depth` deep. */
function prism(w: number, rise: number, depth: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, rise);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

export function addNoelHouses(group: THREE.Group, put: Put, lite = false) {
  const rand = random(31);
  const plan = villagePlan(lite);
  const soft = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2, roughness: 0.95, ...extra });
  // four wall finishes and three roof colours
  const maps = { plaster: surface('plaster'), brick: surface('brick'), timber: surface('timber') };
  const walls = ([['#d9b7a6', maps.plaster], ['#b9736c', maps.brick], ['#a9876f', maps.timber], ['#b3a0c4', maps.plaster]] as const).map(([c, map]) => soft(c, { map }));
  const roofs = ['#6d5282', '#7f4f62', '#55618a'].map((c) => soft(c, { flatShading: true }));
  const snow = soft('#f4edfb'), wood = soft('#5b3a42'), stone = soft('#8b7f9a', { map: maps.brick });
  const glass = panes();
  // the same lamplight, more or less of it
  const lamps = ['#ffffff', '#dccbb8', '#b79a86'].map((color) => new THREE.MeshBasicMaterial(glass ? { map: glass, color } : { color: new THREE.Color('#ffd078').multiply(new THREE.Color(color)) }));
  const shade = new THREE.MeshBasicMaterial({ color: '#2c1c3a', transparent: true, opacity: 0.3, depthWrite: false });
  const soot = halo();
  const contact = new THREE.MeshBasicMaterial({ map: soot ?? null, color: '#3a2a58', transparent: true, opacity: soot ? 0.55 : 0, depthWrite: false });

  const glows: number[] = [];
  const chimneys: THREE.Vector3[] = [];
  /** Where a string of lights can be tied to each house. */
  const ties: { cluster: number; at: THREE.Vector3 }[] = [];

  for (const h of plan) {
    const ground = groundAt(h.x, h.z);
    const at = place(h.x, ground, h.z, h.turn, h.scale);
    const part = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0, tilt = 0) => {
      const m = place(x, y, z, turn);
      if (tilt) m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
      put(mat, geo, at.clone().multiply(m));
    };
    const box = (mat: THREE.Material, w: number, hh: number, d: number, x: number, y: number, z: number) => part(mat, new THREE.BoxGeometry(w, hh, d), x, y, z);
    const window_ = (x: number, y: number, z: number, w = 0.36, hh = 0.44) => {
      box(wood, w + 0.1, hh + 0.1, 0.05, x, y, z);
      part(lamps[Math.floor(rand() * lamps.length)], new THREE.PlaneGeometry(w, hh), x, y, z + 0.03);
      box(snow, w + 0.16, 0.06, 0.12, x, y - hh / 2 - 0.07, z + 0.05);
      glows.push(...new THREE.Vector3(x, y, z + 0.15).applyMatrix4(at).toArray());
    };
    /** Two snowy slopes meeting on a ridge that runs front to back, over a `span` wide top at `y`. */
    const roof = (span: number, length: number, y: number, pitch: number, turn: number, z = 0) => {
      const half = span / 2, angle = Math.atan(pitch), run = half + 0.28;
      const slope = run / Math.cos(angle), rise = half * pitch;
      const turned = (x: number, zz: number): [number, number] => [x * Math.cos(turn) + zz * Math.sin(turn), z - x * Math.sin(turn) + zz * Math.cos(turn)];
      const slab = (mat: THREE.Material, side: number, thick: number, extra: number, lift: number, size = slope) => {
        const mid = (size / 2) * Math.cos(angle);
        const [x, zz] = turned(side * mid, 0);
        part(mat, new THREE.BoxGeometry(size, thick, length + extra), x, y + rise - (size / 2) * Math.sin(angle) + lift, zz, turn, -side * angle);
      };
      for (const side of [-1, 1]) {
        slab(roofs[h.roof], side, 0.1, 0.34, 0.05);
        // snow lies on the upper part, leaving the eave showing
        slab(snow, side, 0.11, 0.38, 0.15, slope * 0.84);
        // and the shadow the overhang throws on the wall
        const [x, zz] = turned(side * (half + 0.012), 0);
        part(shade, new THREE.PlaneGeometry(length, 0.22), x, y - 0.11, zz, turn + side * Math.PI / 2);
        // trim along the eave
        const [ex, ez] = turned(side * run, 0);
        part(wood, new THREE.BoxGeometry(0.07, 0.09, length + 0.36), ex, y - 0.28 * pitch + 0.03, ez, turn);
      }
      const [x, zz] = turned(0, 0);
      part(snow, new THREE.CylinderGeometry(0.11, 0.11, length + 0.38, 6).rotateX(Math.PI / 2), x, y + rise + 0.17, zz, turn);
      part(walls[h.wall], prism(span, rise, length - 0.02), x, y, zz, turn);
    };

    const { width: w, depth: d } = h;
    const floor = 1.15, upper = h.storeys === 2 ? 0.9 : 0;
    const top = 0.14 + floor + upper;
    part(contact, new THREE.PlaneGeometry(w * 1.9, d * 2.2).rotateX(-Math.PI / 2), 0, 0.04, 0.1);
    box(stone, w + 0.16, 0.34, d + 0.16, 0, 0, 0);
    box(walls[h.wall], w, floor, d, 0, 0.14 + floor / 2, 0);
    if (upper) {
      // the upper storey juts a little over a timber band
      box(wood, w + 0.14, 0.09, d + 0.14, 0, 0.14 + floor, 0);
      box(walls[(h.wall + 1) % walls.length], w + 0.06, upper, d + 0.06, 0, 0.14 + floor + upper / 2, 0);
      for (const s of [-1, 1]) window_(s * w * 0.24, 0.14 + floor + upper * 0.52, d / 2 + 0.04, 0.32, 0.4);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(wood, 0.08, top - 0.14, 0.08, sx * (w / 2), (top + 0.14) / 2, sz * (d / 2));

    // a door set back in its frame, with a step
    const door = h.accent === 'bay' ? -w * 0.24 : 0;
    box(wood, 0.36, 0.7, 0.03, door, 0.49, d / 2 + 0.01);
    for (const s of [-1, 1]) box(stone, 0.08, 0.8, 0.14, door + s * 0.23, 0.54, d / 2 + 0.06);
    box(stone, 0.54, 0.08, 0.14, door, 0.95, d / 2 + 0.06);
    box(snow, 0.6, 0.1, 0.28, door, 0.12, d / 2 + 0.16);
    window_(w * 0.31, 0.72, d / 2 + 0.02);
    if (h.accent !== 'bay') window_(-w * 0.31, 0.72, d / 2 + 0.02);

    const gableFront = h.facing === 'gable';
    const span = gableFront ? w : d, length = gableFront ? d : w;
    roof(span, length, top, h.pitch, gableFront ? 0 : Math.PI / 2);
    if (gableFront) window_(0, top + span * h.pitch * 0.2, d / 2 + 0.02, 0.24, 0.24);

    if (h.accent === 'porch') {
      part(roofs[h.roof], new THREE.BoxGeometry(0.85, 0.07, 0.5), door, 1.12, d / 2 + 0.24);
      part(snow, new THREE.BoxGeometry(0.88, 0.08, 0.46), door, 1.19, d / 2 + 0.22);
      for (const s of [-1, 1]) box(wood, 0.05, 0.98, 0.05, door + s * 0.38, 0.62, d / 2 + 0.44);
    } else if (h.accent === 'bay') {
      // a gabled wing standing forward
      const bw = w * 0.42, bx = w * 0.27;
      box(walls[h.wall], bw, floor, 0.5, bx, 0.14 + floor / 2, d / 2 + 0.2);
      part(walls[h.wall], prism(bw, bw * 0.45, 0.5), bx, 0.14 + floor, d / 2 + 0.2);
      for (const s of [-1, 1]) part(snow, new THREE.BoxGeometry(bw * 0.72, 0.09, 0.66), bx + s * bw * 0.27, 0.14 + floor + bw * 0.24, d / 2 + 0.2, 0, -s * Math.atan(0.9));
      window_(bx, 0.72, d / 2 + 0.47, 0.34, 0.46);
    } else if (!gableFront) {
      // a dormer on the slope facing the tree
      const y = top + d * h.pitch * 0.16;
      box(walls[h.wall], 0.54, 0.4, 0.5, 0, y + 0.1, d / 2 - 0.1);
      for (const s of [-1, 1]) part(snow, new THREE.BoxGeometry(0.42, 0.08, 0.62), s * 0.16, y + 0.38, d / 2 - 0.1, 0, -s * 0.6);
      window_(0, y + 0.1, d / 2 + 0.17, 0.26, 0.22);
    }

    if (h.chimney) {
      const cx = gableFront ? h.chimney * w * 0.26 : h.chimney * w * 0.3;
      const cz = gableFront ? -d * 0.18 : -d * 0.14;
      const cy = top + (span * h.pitch) / 2;
      box(stone, 0.26, 0.7, 0.26, cx, cy, cz);
      box(snow, 0.34, 0.09, 0.34, cx, cy + 0.39, cz);
      chimneys.push(new THREE.Vector3(cx, cy + 0.55, cz).applyMatrix4(at));
    }
    // a drift banked against one side
    part(snow, new THREE.SphereGeometry(0.42, 8, 5).scale(1.3, 0.42, 1), (rand() < 0.5 ? -1 : 1) * w * 0.55, 0.02, d * 0.36);
    ties.push({ cluster: h.cluster, at: new THREE.Vector3(0, top - 0.04, d / 2 + 0.34).applyMatrix4(at) });
  }

  // small bulbs on a dark wire, only between neighbours in a huddle
  const wire = new THREE.MeshBasicMaterial({ color: '#5a4560' }), bulb = new THREE.MeshBasicMaterial({ color: '#ffd58a' });
  for (let i = 1; i < ties.length; i++) {
    const from = ties[i - 1], to = ties[i];
    if (from.cluster !== to.cluster) continue;
    const curve = new THREE.QuadraticBezierCurve3(from.at, from.at.clone().lerp(to.at, 0.5).setY(Math.min(from.at.y, to.at.y) - 0.55), to.at);
    put(wire, new THREE.TubeGeometry(curve, 8, 0.012, 3), new THREE.Matrix4());
    for (let k = 1; k < 8; k++) {
      const p = curve.getPoint(k / 8);
      put(bulb, new THREE.OctahedronGeometry(0.055), place(p.x, p.y - 0.05, p.z));
    }
  }

  const map = halo();
  if (map) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ map, color: '#ffb457', size: 1.3, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    points.frustumCulled = false;
    group.add(points);
  }
  return { plan, chimneys };
}
