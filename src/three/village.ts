/**
 * The Tết village behind the tree: tiled curved roofs with lantern-hung eaves, paper-screen windows, misty
 * hills and lanterns rising. Two-storey dwellings stand to the left and behind, single-storey pavilions to
 * the right, as seen from where the camera starts.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { occasionLook } from '../lib/occasion';
import { collector, finished, groundAt, halo, painted, place, random } from './scenery';

type Point = [number, number, number];

/** A surface from rows of points, shaded smoothly. */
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
export function curvedRoof(w: number, d: number, h: number) {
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
    slopes.push(sheet(4, 8, at));
    trim.push(sheet(1, 8, (u, v) => { const [x, y, z] = at(u, 0); return [x, y - 0.09 + v * 0.1, z]; }));
  });
  return { slopes, trim };
}

/** Rows of rounded tiles, to multiply with the roof's colour. */
const tiles = () => {
  const t = painted(64, 64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, '#77727c');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#77727c');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, 64);
    }
    ctx.fillStyle = 'rgba(40,20,40,0.28)';
    for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 64, 2);
  });
  if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); }
  return t;
};

/** Lamplight behind a paper screen in a wooden lattice. */
const paperScreen = () => painted(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 38, 4, 32, 32, 46);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.55, '#ffd078');
  g.addColorStop(1, '#e88f45');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#6b3428';
  for (const x of [0, 20, 41, 60]) ctx.fillRect(x, 0, 4, 64);
  for (const y of [0, 30, 60]) ctx.fillRect(0, y, 64, 4);
});

export function buildVillage(lite = false) {
  const { scenery } = occasionLook('tet');
  const rand = random(11);
  const group = new THREE.Group();
  const updates: ((time: number) => void)[] = [];
  const { put, into } = collector();

  const soft = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2, roughness: 0.9, ...extra });
  const walls = scenery.walls.map((c) => soft(c));
  // warm terracotta and slate, sharing one tile picture
  const tileMap = tiles();
  const roofs = ['#8a3f3c', scenery.roof].map((c) => soft(c, { map: tileMap ?? null, side: THREE.DoubleSide }));
  const gold = soft(scenery.trim, { metalness: 0.3, roughness: 0.5 }), red = soft('#b8323a', { side: THREE.DoubleSide });
  const wood = soft('#4a2436'), stone = soft('#8d6a80');
  const screen = paperScreen();
  const window_ = new THREE.MeshBasicMaterial(screen ? { map: screen } : { color: '#ffd078' });
  const lantern = new THREE.MeshBasicMaterial({ color: '#ff5a3c' });

  /** Points of light: one halo each for the windows and the eave lanterns. */
  const lit: { window: number[]; lantern: number[] } = { window: [], lantern: [] };

  // `plain` for the far ones, whose posts and lanterns the haze would swallow
  const house = (x: number, z: number, turn: number, scale: number, storeys: 1 | 2, i: number, plain: boolean) => {
    const at = place(x, groundAt(x, z), z, turn, scale);
    const part = (mat: THREE.Material, geo: THREE.BufferGeometry, px: number, py: number, pz: number) => put(mat, geo, at.clone().multiply(place(px, py, pz)));
    const glow = (list: number[], px: number, py: number, pz: number) => list.push(...new THREE.Vector3(px, py, pz).applyMatrix4(at).toArray());
    const roof = roofs[i % 2], wall = walls[i % walls.length];
    const cap = (w: number, d: number, h: number, y: number) => {
      const { slopes, trim } = curvedRoof(w, d, h);
      for (const geo of slopes) part(roof, geo, 0, y, 0);
      for (const geo of trim) part(red, geo, 0, y, 0);
      // gold along the ridge, with an ornament at each end
      part(gold, new THREE.CylinderGeometry(0.06, 0.06, w * 0.42, 5).rotateZ(Math.PI / 2), 0, y + h, 0);
      for (const s of [-1, 1]) part(gold, new THREE.SphereGeometry(0.1, 6, 4), s * w * 0.21, y + h + 0.05, 0);
    };
    const floor = (w: number, d: number, h: number, y: number, panes: number[]) => {
      part(wall, new THREE.BoxGeometry(w, h, d), 0, y + h / 2, 0);
      if (!plain) for (const s of [-1, 1]) part(wood, new THREE.CylinderGeometry(0.07, 0.07, h, 5), s * (w / 2), y + h / 2, d / 2);
      part(wood, new THREE.BoxGeometry(w + 0.1, 0.1, d + 0.1), 0, y + h - 0.05, 0);
      for (const px of panes) {
        part(window_, new THREE.PlaneGeometry(0.46, Math.min(0.62, h * 0.55)), px * w, y + h * 0.45, d / 2 + 0.02);
        glow(lit.window, px * w, y + h * 0.45, d / 2 + 0.2);
      }
    };
    const hang = (w: number, d: number, y: number) => {
      if (plain) return;
      for (const s of [-1, 1]) {
        const px = s * w * 0.44, pz = d / 2 + 0.34;
        part(wood, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 3), px, y - 0.1, pz);
        part(lantern, new THREE.SphereGeometry(0.17, 8, 6).scale(1, 0.85, 1), px, y - 0.34, pz);
        for (const cy of [-0.19, -0.49]) part(gold, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 6), px, y + cy, pz);
        glow(lit.lantern, px, y - 0.34, pz + 0.1);
      }
    };
    const w = 2.6 + rand() * 0.6, d = 1.8 + rand() * 0.4;
    part(stone, new THREE.BoxGeometry(w + 0.5, 0.22, d + 0.5), 0, 0.08, 0);
    if (storeys === 2) {
      floor(w, d, 1.25, 0.19, [-0.27, 0.27]);
      part(wood, new THREE.PlaneGeometry(0.42, 0.8), 0, 0.6, d / 2 + 0.02);
      cap(w + 1.1, d + 0.9, 0.62, 1.42);
      hang(w, d, 1.45);
      floor(w * 0.68, d * 0.72, 0.95, 1.9, [-0.2, 0.2]);
      cap(w * 0.68 + 1, d * 0.72 + 0.8, 0.85, 2.83);
    } else {
      // a pavilion: broad, low, its front all screens
      floor(w, d, 1.15, 0.19, [-0.3, 0, 0.3]);
      cap(w + 1.3, d + 1, 0.95, 1.32);
      hang(w, d, 1.36);
    }
  };

  // the view from the start looks along −z: d > 0 is to the left of it. A hand-placed front, then the rest
  const front: [number, number, number, 1 | 2][] = [
    // d, radius, scale, storeys
    [0.74, 23, 1.2, 2], [0.45, 26, 1.1, 2], [0.14, 31, 0.9, 2],
    [-0.16, 32, 0.9, 1], [-0.45, 25.5, 1.1, 1], [-0.75, 23, 1.2, 1],
  ];
  const rest = lite ? 6 : 10;
  for (let i = 0; i < rest; i++) {
    const d = 1.1 + (i / (rest - 1)) * (Math.PI * 2 - 2.2);
    front.push([d > Math.PI ? d - Math.PI * 2 : d, 23 + rand() * 4, 0.95 + rand() * 0.25, d < Math.PI ? 2 : 1]);
  }
  // smaller ones far behind, softened by the haze
  const far = lite ? 0 : 12;
  for (let i = 0; i < far; i++) {
    const d = (i / far) * Math.PI * 2 + 0.3;
    front.push([d, 37 + rand() * 3, 0.75, i % 3 ? 1 : 2]);
  }
  front.forEach(([d, r, scale, storeys], i) => {
    const a = Math.PI + d;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    // turned to face the tree
    house(x, z, a + Math.PI, scale, storeys, i, r > 35);
  });
  into(group, (list) => mergeGeometries(list));

  // halos about windows and lanterns
  const halos = (positions: number[], color: string, size: number, opacity: number) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const map = halo();
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: map ?? null, color, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    points.frustumCulled = false;
    points.visible = !!map;
    group.add(points);
    return points;
  };
  halos(lit.window, '#ffb052', 2, 0.42);
  const eaveGlow = halos(lit.lantern, '#ff5a2c', 1.7, 0.6);
  updates.push((time) => { (eaveGlow.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(time * 1.8) * 0.1; });

  /** A colour for every vertex, chosen by where it is. */
  const tint = (geo: THREE.BufferGeometry, at: (x: number, y: number, z: number) => [THREE.Color, number]) => {
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const [c, alpha] = at(p.getX(i), p.getY(i), p.getZ(i));
      colors.set([c.r, c.g, c.b, alpha], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    return geo;
  };

  // ground: pale about the pedestal, dusky far off
  const [near, mid, rim] = [scenery.ground, '#b9849f', '#855578'].map((c) => new THREE.Color(c));
  const land = new THREE.RingGeometry(0.1, 52, 64, 18).rotateX(-Math.PI / 2);
  const spot = land.attributes.position;
  for (let i = 0; i < spot.count; i++) spot.setY(i, groundAt(spot.getX(i), spot.getZ(i)));
  land.computeVertexNormals();
  tint(land, (x, _, z) => {
    const r = Math.hypot(x, z);
    return [r < 16 ? near.clone().lerp(mid, r / 16) : mid.clone().lerp(rim, Math.min(1, (r - 16) / 24)), 1];
  });
  group.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#5a2e48', emissiveIntensity: 0.3, roughness: 0.95 })));

  // lamplight pooling about the pedestal
  const pool = halo();
  if (pool) {
    const glow = new THREE.Mesh(new THREE.CircleGeometry(7.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, color: '#ffb98a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = -0.12;
    group.add(glow);
  }

  // hills that fade into the haze at their feet, and a low mist before the far houses
  const haze = new THREE.Color(scenery.haze![0]);
  const hill = (radius: number, base: number, swing: number, phase: number, color: string) => {
    const geo = new THREE.CylinderGeometry(radius, radius, 1, 144, 4, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const top = base + swing * (Math.sin(a * 6 + phase) * 0.55 + Math.sin(a * 11 + phase * 2) * 0.3 + Math.sin(a * 23 + phase) * 0.12);
      p.setY(i, -1 + (p.getY(i) + 0.5) * (top + 1));
    }
    const peak = new THREE.Color(color);
    tint(geo, (_, y) => [haze.clone().lerp(peak, Math.min(1, Math.max(0, y / base))), 1]);
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  };
  scenery.mountains.forEach((color, i) => hill(51 - i * 8, 6 - i * 2.6, 2.4 - i * 0.9, i * 2.3 + 0.6, color));
  const mist = tint(new THREE.CylinderGeometry(29, 29, 3, 96, 3, true).translate(0, 1.2, 0), (_, y) => [haze, 0.55 * Math.max(0, 1 - (y + 0.3) / 3) ** 1.3]);
  group.add(new THREE.Mesh(mist, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false })));

  // paper lanterns rising: narrow at the mouth, full at the shoulder, bright from the flame below
  const count = lite ? 14 : 34;
  const shape = new THREE.LatheGeometry([[0.001, -0.42], [0.22, -0.42], [0.33, -0.15], [0.4, 0.16], [0.33, 0.37], [0.001, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const flame = new THREE.Color('#fff0c0'), paper = new THREE.Color('#ff7a48');
  const body = tint(shape, (_, y) => [flame.clone().lerp(paper, Math.min(1, (y + 0.42) / 0.7)), 1]);
  const lanterns = new THREE.InstancedMesh(body, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), count);
  lanterns.frustumCulled = false;
  const all = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + rand() * 0.5, r: 18 + rand() * 16, from: rand(), speed: 0.008 + rand() * 0.02, size: 0.85 + rand() ** 2 * 1.7, p: rand() * 6,
  }));
  const glows = halos(Array<number>(count * 3).fill(0), '#ff9a52', 4.6, 0.6);
  const dummy = new THREE.Object3D(), shade = new THREE.Color();
  const float = (time: number) => {
    all.forEach((l, i) => {
      const k = (l.from + time * l.speed) % 1;
      const a = l.a + Math.sin(time * 0.15 + l.p) * 0.07;
      dummy.position.set(Math.sin(a) * l.r, 3 + k * 11, Math.cos(a) * l.r);
      dummy.rotation.set(Math.sin(time * 0.7 + l.p) * 0.09, time * 0.3 + l.p, Math.sin(time * 0.5 + l.p) * 0.06);
      dummy.scale.setScalar(l.size);
      dummy.updateMatrix();
      lanterns.setMatrixAt(i, dummy.matrix);
      lanterns.setColorAt(i, shade.setScalar(0.9 + Math.sin(time * 1.6 + l.p) * 0.1));
      glows.geometry.attributes.position.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z);
    });
    lanterns.instanceMatrix.needsUpdate = true;
    lanterns.instanceColor!.needsUpdate = true;
    glows.geometry.attributes.position.needsUpdate = true;
  };
  float(0);
  updates.push(float);
  group.add(lanterns);
  lanterns.name = 'sky-lanterns';

  return finished(group, updates, {
    style: 'festival',
    assets: ['village-houses', 'curved-roofs', 'paper-windows', 'red-lanterns', 'misty-hills', 'ground-mist', 'paper-lanterns'],
  });
}
