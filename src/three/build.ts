/** Plain three.js builders shared by the live view and the offscreen image export. */
import * as THREE from 'three';
import type { Card, Decor, Occasion, Topper } from '../types';
import { occasionLook } from '../lib/occasion';
import { BOTTOM_Y, TIERS, TOP_Y, pointOnTree, radiusAt, yAt } from '../lib/layout';
import { photoSrc } from '../lib/photos';
import { foliageShades } from '../lib/colors';
import { isPine } from '../lib/flat';
import { GIFT_SLOTS } from '../lib/gifts';
import type { Silhouette } from '../lib/archetypes';
import { buildArchetype } from './archetypes';
import { createGiftSet, type GiftPaint } from './gifts';
import { COIN_TONES, coinGeometry, tetCard } from './tet';
import { tetHang, type TetHang } from '../lib/hanging';

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of [m.material].flat()) {
      if (!mat) continue;
      (mat as THREE.SpriteMaterial).map?.dispose();
      mat.dispose();
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function skyTexture(occasion?: Occasion): THREE.Texture {
  const { sky, bokeh } = occasionLook(occasion);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 1024);
  // the horizon sits a little above the middle of the picture; the ground covers what is below
  sky.forEach((color, i) => grad.addColorStop((i / (sky.length - 1)) * 0.43, color));
  grad.addColorStop(1, sky[Math.floor(sky.length / 2)]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 1024);
  const r = rng(7);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5})`;
    g.beginPath();
    g.arc(r() * 1024, r() * 750, r() * 1.4 + 0.3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 22; i++) {
    const x = r() * 1024, y = 420 + r() * 560, rad = 14 + r() * 46;
    const b = g.createRadialGradient(x, y, 0, x, y, rad);
    b.addColorStop(0, `rgba(${bokeh},0.13)`);
    b.addColorStop(1, `rgba(${bokeh},0)`);
    g.fillStyle = b;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function addEnvironment(scene: THREE.Scene, occasion?: Occasion) {
  const [above, below] = occasionLook(occasion).light;
  scene.add(new THREE.HemisphereLight(above, below, 1.1));
  const key = new THREE.DirectionalLight('#ffe2b8', 1.7);
  key.position.set(3, 6, 5);
  const rim = new THREE.DirectionalLight('#6f9cff', 1.1);
  rim.position.set(-5, 3, -4);
  // a warm glow from the front. Not a point light: cards and the wider trees reach to within a few
  // centimetres of where it stood, and burnt out to white there, read cards included
  const warm = new THREE.DirectionalLight('#ffb45c', 0.9);
  warm.position.set(0, 1.2, 4);
  scene.add(key, rim, warm);
}

/** Trunk, foliage (or wooden slats), pot, snow ground and palette ornaments; other archetypes have their own. */
/** `envelopes` is the Tết look; `under` says what stands below the tree, when not simply what that implies. */
export function buildScenery(style: Silhouette, colors: string[], decor: Decor[], foliageTone?: string, paint: GiftPaint = [], envelopes = false, under: { lixi?: boolean; slots?: readonly number[] } = {}) {
  const lixi = under.lixi ?? envelopes;
  if (!isPine(style)) return buildArchetype(style, colors, decor, foliageTone, rng(42), paint, envelopes, { lixi, slots: under.slots });
  const group = new THREE.Group();
  const r = rng(42);
  const dimmable: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  const track = (m: THREE.MeshStandardMaterial) => { dimmable.push({ m, base: m.color.clone() }); return m; };
  const dummy = new THREE.Object3D();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, TOP_Y - 0.1, 12), track(std(style === 'wood' ? '#8b5e3c' : '#4a2f1d')));
  trunk.position.y = (TOP_Y - 0.1) / 2;
  group.add(trunk);

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.5, 24), track(std('#7a1f2b', { roughness: 0.45 })));
  pot.position.y = 0.25;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.035, 8, 32), std('#d4a017', { metalness: 0.7, roughness: 0.3 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.46;
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.4, 0.1, 48), track(std('#b9cbe6', { roughness: 0.95 })));
  ground.position.y = -0.05;
  group.add(pot, band, ground);

  let foliage: THREE.Object3D;
  if (style === 'wood') {
    const wood = new THREE.Group();
    const mat = track(std(foliageTone ?? '#b98a5e', { roughness: 0.8 }));
    for (let i = 0; i < 11; i++) {
      const h = i / 11;
      const len = radiusAt(style, h) * 2;
      for (const turn of [0, Math.PI / 2]) {
        const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, len, 8), mat);
        slat.rotation.set(0, turn + i * 0.22, Math.PI / 2, 'YXZ');
        slat.position.y = yAt(h) + (turn ? 0.04 : 0);
        wood.add(slat);
      }
    }
    foliage = wood;
  } else {
    const count = style === 'slim' ? 3800 : 5200;
    const geo = new THREE.ConeGeometry(0.035, 0.34, 4);
    geo.translate(0, 0.17, 0);
    const mat = track(std('#ffffff', { roughness: 0.85 }));
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const greens = foliageShades(style, foliageTone);
    const color = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const tiers = 8;
    for (let i = 0; i < count; i++) {
      // tiered silhouette: needles crowd towards the lower rim of each tier
      const h = Math.pow(r(), 1.35);
      const tiered = style === 'tiered';
      const tierT = (h * (tiered ? TIERS : tiers)) % 1;
      const a = r() * Math.PI * 2;
      // the tiered silhouette already comes from radiusAt; thin out the tops of its tiers so the gaps read
      if (tiered && tierT > 0.55 && r() < 0.92) { dummy.scale.setScalar(0); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); inst.setColorAt(i, color.set('#000000')); continue; }
      const rad = radiusAt(style, h) * (tiered ? 1 : 1.05 - tierT * 0.3) * (0.45 + 0.55 * Math.sqrt(r()));
      dir.set(Math.sin(a), -0.15 - r() * 0.5 + h * 0.5, Math.cos(a)).normalize();
      dummy.position.set(Math.sin(a) * Math.max(0, rad - 0.24), yAt(h) + (r() - 0.5) * (tiered ? 0.06 : 0.18), Math.cos(a) * Math.max(0, rad - 0.24));
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.scale.setScalar((0.75 + r() * 0.55) * (tiered ? 0.68 : 1));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      const snowy = style === 'frosted' && rad > radiusAt(style, h) * 0.8 && r() < 0.55;
      inst.setColorAt(i, color.set(greens[snowy ? 2 + Math.floor(r() * 2) : Math.floor(r() * (style === 'frosted' ? 2 : 4))]));
    }
    foliage = inst;
  }
  group.add(foliage);

  // at Tết the baubles are lucky coins
  const tones = envelopes ? COIN_TONES : colors;
  const balls = tones.map((c) => std(c, { metalness: 0.75, roughness: 0.22, emissive: c, emissiveIntensity: 0.12 }));
  const ballGeo = envelopes ? coinGeometry(0.085) : new THREE.SphereGeometry(0.085, 20, 14);
  const n = !decor.includes('baubles') ? 0 : style === 'wood' ? 18 : style === 'slim' ? 26 : 34;
  for (let i = 0; i < n; i++) {
    const h = 0.04 + (i / n) * 0.82;
    const b = new THREE.Mesh(ballGeo, balls[i % balls.length]);
    b.position.set(...pointOnTree(style, { h, a: i * 2.39996 + 1 }, style === 'wood' ? 0 : 0.02));
    if (style === 'wood') b.position.y -= 0.12;
    b.scale.setScalar(0.8 + r() * 0.5);
    if (envelopes) b.rotation.y = i * 2.39996 + 1;
    group.add(b);
  }

  if (decor.includes('ribbons')) {
    const ribbon = std(colors[0], { metalness: 0.55, roughness: 0.35, emissive: colors[0], emissiveIntensity: 0.18 });
    dimmable.push({ m: ribbon, base: ribbon.color.clone() });
    const path: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) {
      const h = 0.02 + (i / 120) * 0.86;
      path.push(new THREE.Vector3(...pointOnTree(style, { h, a: h * Math.PI * 2 * 3.2 + Math.PI }, 0.07)));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 320, 0.022, 6), ribbon));
    for (let i = 0; i < 7; i++) {
      const h = 0.1 + i * 0.11;
      const a = i * 2.39996 + 0.4;
      const bow = new THREE.Group();
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 18), ribbon);
        loop.position.x = side * 0.06;
        loop.scale.y = 0.65;
        bow.add(loop);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.01), ribbon);
        tail.position.set(side * 0.035, -0.08, 0);
        tail.rotation.z = side * 0.4;
        bow.add(tail);
      }
      bow.position.set(...pointOnTree(style, { h, a }, 0.09));
      bow.rotation.y = a;
      group.add(bow);
    }
  }

  const gifts = createGiftSet(lixi ? paint : undefined, under.slots);
  if (decor.includes('gifts')) {
    for (let i = 0; i < GIFT_SLOTS; i++) {
      const a = -1.15 + i * 0.47 + (i > 2 ? 0.2 : -0.2);
      const size = 0.24 + r() * 0.16;
      const box = new THREE.Group();
      const lid = new THREE.Group();
      lid.name = 'lid';
      lid.position.y = size * 0.62;
      const wrap = std(paint[i]?.color ?? colors[i % colors.length], { roughness: 0.4, metalness: 0.2 });
      const ribbon = paint[i]?.ribbon;
      const tie = std(ribbon ?? '#fff4d6', { emissive: ribbon ?? '#ffdf9a', emissiveIntensity: 0.25 });
      const part = (parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, y: number) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.y = y;
        parent.add(mesh);
      };
      part(box, size, size * 0.62, size, wrap, size * 0.31);
      part(box, size * 0.16, size * 0.62, size * 1.02, tie, size * 0.31);
      part(box, size * 1.02, size * 0.62, size * 0.16, tie, size * 0.31);
      part(lid, size * 1.1, size * 0.18, size * 1.1, wrap, size * 0.09);
      part(lid, size * 0.16, size * 0.2, size * 1.12, tie, size * 0.09);
      part(lid, size * 1.12, size * 0.2, size * 0.16, tie, size * 0.09);
      box.add(lid);
      box.position.set(Math.sin(a) * 1.35, 0, Math.cos(a) * 1.35);
      box.rotation.y = r() * 1.5;
      gifts.add(i, box, size);
    }
  }

  if (decor.includes('snowflakes')) {
    const ice = std('#eaf6ff', { emissive: '#bfe3ff', emissiveIntensity: 0.7, roughness: 0.2 });
    const geo = new THREE.OctahedronGeometry(0.06);
    for (let i = 0; i < 26; i++) {
      const h = 0.05 + (i / 26) * 0.84;
      const flake = new THREE.Mesh(geo, ice);
      flake.position.set(...pointOnTree(style, { h, a: i * 2.39996 + 2.6 }, 0.08));
      flake.scale.set(1, 1.6, 0.35);
      flake.rotation.y = i;
      group.add(flake);
    }
  }

  return {
    group,
    gifts,
    foliage,
    /** Nothing on a pine moves. */
    update(_time: number, _still: boolean) {},
    setDim(k: number) {
      for (const d of dimmable) d.m.color.copy(d.base).multiplyScalar(k);
      for (const b of balls) { b.emissiveIntensity = 0.12 * k; b.color.set(tones[balls.indexOf(b)]).multiplyScalar(k); }
    },
  };
}

export function buildLights(style: Silhouette, colors: string[]) {
  const count = 170;
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), count);
  const dummy = new THREE.Object3D();
  const cols = colors.map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const h = (i / count) * 0.94;
    // on the globe the lights ring the wooden base, and the snowman's stop below the face
    const at = style === 'snow_globe' ? { h: 0.01 + (i % 2) * 0.13, a: (i / count) * Math.PI * 2 }
      : { h: style === 'snowman' ? h * 0.66 : h, a: h * Math.PI * 2 * 6.5 };
    dummy.position.set(...pointOnTree(style, at, style === 'snow_globe' ? -0.08 : 0.05));
    dummy.position.y -= 0.04 + Math.sin(i * 1.3) * 0.03;
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  const tmp = new THREE.Color();
  const update = (time: number, dim: number) => {
    for (let i = 0; i < count; i++) {
      const k = (1.7 + Math.sin(time * 2.2 + i * 1.7) * 0.9) * dim;
      inst.setColorAt(i, tmp.copy(cols[i % cols.length]).multiplyScalar(k));
    }
    inst.instanceColor!.needsUpdate = true;
  };
  update(0, 1);
  return { object: inst, update };
}

function starShape(outer: number, inner: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
  }
  return s;
}

const extrude = (shape: THREE.Shape, depth: number) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  g.center();
  return g;
};

export function buildTopper(kind: Topper, locked: boolean) {
  const group = new THREE.Group();
  const mat = locked
    ? std('#6b7488', { metalness: 0.6, roughness: 0.45 })
    : std('#ffd479', { emissive: '#ffb52e', emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.3 });
  const add = (geo: THREE.BufferGeometry, x = 0, y = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, 0);
    group.add(m);
    return m;
  };
  if (kind === 'gear') {
    const shape = new THREE.Shape();
    for (let i = 0; i < 40; i++) {
      const a = (Math.floor((i + 1) / 2) / 20) * Math.PI * 2;
      const rad = Math.floor(i / 2) % 2 ? 0.25 : 0.34;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.1, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    add(extrude(shape, 0.09));
    add(new THREE.TorusGeometry(0.15, 0.022, 8, 32));
  } else if (kind === 'cherry') {
    for (const [x, y] of [[-0.14, -0.1], [0.15, -0.14]]) {
      add(new THREE.SphereGeometry(0.14, 24, 18), x, y);
      const stem = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y + 0.12, 0), new THREE.Vector3(x * 0.6, 0.2, 0), new THREE.Vector3(0.1, 0.34, 0));
      add(new THREE.TubeGeometry(stem, 16, 0.018, 8));
    }
  } else if (kind === 'crystal') {
    add(new THREE.OctahedronGeometry(0.2)).scale.y = 1.9;
    for (const s of [-1, 1]) {
      const side = add(new THREE.OctahedronGeometry(0.11), 0.22 * s, -0.1);
      side.scale.y = 1.8;
      side.rotation.z = -0.6 * s;
    }
  } else if (kind === 'snowflake') {
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI) / 3;
      add(new THREE.BoxGeometry(0.66, 0.05, 0.05)).rotation.z = angle;
      for (const s of [-1, 1]) add(new THREE.OctahedronGeometry(0.07), Math.cos(angle) * 0.33 * s, Math.sin(angle) * 0.33 * s);
    }
    add(new THREE.OctahedronGeometry(0.1));
  } else if (kind === 'angel') {
    add(new THREE.ConeGeometry(0.19, 0.42, 20), 0, -0.07);
    add(new THREE.SphereGeometry(0.085, 18, 14), 0, 0.2);
    add(new THREE.TorusGeometry(0.075, 0.012, 8, 24), 0, 0.34).rotation.x = Math.PI / 2.4;
    for (const s of [-1, 1]) {
      const wing = new THREE.Shape();
      wing.moveTo(0, 0);
      wing.bezierCurveTo(0.12 * s, 0.26, 0.38 * s, 0.24, 0.36 * s, 0.02);
      wing.bezierCurveTo(0.28 * s, 0.06, 0.22 * s, -0.08, 0.14 * s, -0.04);
      wing.lineTo(0, -0.1);
      add(new THREE.ExtrudeGeometry(wing, { depth: 0.03, bevelEnabled: false }), 0.06 * s, 0.02).position.z = -0.07;
    }
  } else if (kind === 'bow') {
    add(new THREE.SphereGeometry(0.075, 16, 12));
    for (const s of [-1, 1]) {
      const loop = add(new THREE.TorusGeometry(0.14, 0.045, 10, 28), 0.18 * s, 0.03);
      loop.scale.y = 0.65;
      loop.rotation.z = 0.25 * s;
      add(new THREE.BoxGeometry(0.085, 0.3, 0.03), 0.1 * s, -0.17).rotation.z = 0.45 * s;
    }
  } else if (kind === 'bell') {
    const profile = [[0.27, -0.2], [0.21, -0.14], [0.17, 0.02], [0.14, 0.14], [0.08, 0.2], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(profile, 28)).material.side = THREE.DoubleSide;
    add(new THREE.TorusGeometry(0.265, 0.022, 8, 32), 0, -0.2).rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(0.065, 14, 10), 0, -0.23);
    add(new THREE.TorusGeometry(0.05, 0.015, 8, 18), 0, 0.27);
  } else {
    let shape = new THREE.Shape();
    if (kind === 'heart') {
      shape.moveTo(0, -0.28);
      shape.bezierCurveTo(-0.45, 0.02, -0.28, 0.38, 0, 0.14);
      shape.bezierCurveTo(0.28, 0.38, 0.45, 0.02, 0, -0.28);
    } else if (kind === 'moon') {
      shape.moveTo(0.12, 0.34);
      shape.bezierCurveTo(-0.45, 0.34, -0.45, -0.34, 0.08, -0.34);
      shape.bezierCurveTo(0.2, -0.34, 0.3, -0.27, 0.34, -0.18);
      shape.bezierCurveTo(-0.16, -0.26, -0.2, 0.2, 0.12, 0.34);
    } else shape = starShape(0.36, 0.16);
    add(extrude(shape, 0.09));
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffcf6e', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: locked ? 0 : 0.8 }));
  halo.scale.setScalar(1.5);
  halo.raycast = () => {};
  group.add(halo);
  group.position.y = TOP_Y + 0.28;
  group.userData.topper = true;
  return group;
}

/** Draws a photo into a 4:5 window, cover-fitted, so portrait and landscape shots both work. */
function photoTexture(src: string, onReady: (t: THREE.Texture) => void): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 320; c.height = 400;
      const g = c.getContext('2d')!;
      const k = Math.max(c.width / img.width, c.height / img.height);
      g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      onReady(t);
      resolve();
    };
    img.onerror = () => resolve(); // a blocked link keeps the plain frame
    img.src = src;
  });
}

function cardMesh(card: Card, color: string, photos: boolean, pending: Promise<void>[], hang?: TetHang) {
  const load = (picture: THREE.MeshBasicMaterial) => {
    if (!photos || !card.image) return;
    pending.push(photoTexture(photoSrc(card.image), (tex) => { picture.map = tex; picture.color.set('#dddddd'); picture.userData.color = picture.color.clone(); picture.needsUpdate = true; }));
  };
  if (hang) {
    const { group, picture } = tetCard(hang, color, card.shape === 'polaroid');
    if (picture) load(picture);
    return group;
  }
  const main = std(color, { emissive: color, emissiveIntensity: 0.55, metalness: 0.35, roughness: 0.35 });
  const trim = std('#fff4d6', { emissive: '#ffdf9a', emissiveIntensity: 0.7 });
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  if (card.shape === 'gift') {
    add(new THREE.BoxGeometry(0.26, 0.24, 0.2), main);
    add(new THREE.BoxGeometry(0.05, 0.25, 0.21), trim);
    add(new THREE.BoxGeometry(0.27, 0.045, 0.21), trim);
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.045, 0.014, 8, 16), trim, s * 0.045, 0.15, 0).rotation.z = s * 0.5;
  } else if (card.shape === 'star') {
    add(extrude(starShape(0.19, 0.085), 0.06), main);
  } else if (card.shape === 'polaroid') {
    add(new THREE.BoxGeometry(0.32, 0.4, 0.025), std('#fbf6ea', { roughness: 0.8, emissive: '#fbf6ea', emissiveIntensity: 0.18 }));
    const picture = new THREE.MeshBasicMaterial({ color: color });
    add(new THREE.PlaneGeometry(0.27, 0.31), picture, 0, 0.025, 0.015);
    add(new THREE.BoxGeometry(0.1, 0.035, 0.035), main, 0, 0.205, 0);
    for (const child of g.children) { child.position.multiplyScalar(1.25); child.scale.setScalar(1.25); }
    load(picture);
  } else if (card.shape === 'envelope') {
    add(new THREE.BoxGeometry(0.34, 0.23, 0.04), main);
    const flap = new THREE.Shape();
    flap.moveTo(-0.17, 0.115); flap.lineTo(0.17, 0.115); flap.lineTo(0, -0.02);
    add(new THREE.ShapeGeometry(flap), trim, 0, 0, 0.022);
    add(new THREE.SphereGeometry(0.028, 10, 8), main, 0, 0, 0.035);
  } else {
    add(new THREE.SphereGeometry(0.15, 24, 18), main);
    add(new THREE.TorusGeometry(0.15, 0.012, 8, 32), trim).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), trim, 0, 0.165, 0);
  }
  return g;
}

export interface CardView { opened: Set<string>; openMode: boolean; focusId: string | null; hoverId: string | null }

/**
 * How a hanging card is lit. Unopened cards are bright and pulse (pulse runs 0…1); opened ones are
 * dimmed, and lift only slightly while hovered or focused: the pointer often rests on the card just
 * read, which must not look unread again.
 */
export function cardLook(opened: boolean, active: boolean, pulse: number) {
  if (opened) return { shade: active ? 0.5 : 0.38, opacity: active ? 0.75 : 0.6, emissive: active ? 0.2 : 0.12, halo: active ? 0.12 : 0.06, haloSize: 0.55 };
  return { shade: 1, opacity: 1, emissive: 1.1 + pulse * 1.1 + (active ? 0.5 : 0), halo: active ? 0.9 : 0.55 + pulse * 0.4, haloSize: 0.7 + pulse * 0.4 + (active ? 0.35 : 0) };
}

type Lit = THREE.MeshBasicMaterial & Partial<Pick<THREE.MeshStandardMaterial, 'emissiveIntensity'>>;

export function buildHanging(style: Silhouette, cards: Card[], colors: Record<string, string>, photos = true, occasion?: Occasion, boxes?: 'gift') {
  const pending: Promise<void>[] = [];
  const group = new THREE.Group();
  const glow = glowTexture();
  const stringMat = new THREE.MeshBasicMaterial({ color: '#d9c48a' });
  // a bigger invisible target for fingers
  const hitGeo = new THREE.SphereGeometry(globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.3 : 0.25, 8, 6);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const nodes = cards.map((card, i) => {
    const node = new THREE.Group();
    node.position.set(...pointOnTree(style, card.pos, 0.2));
    node.position.y += 0.22;
    node.rotation.y = card.pos.a;
    node.userData.cardId = card.id;
    const sway = new THREE.Group();
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.1, 4), stringMat);
    string.position.y = -0.04;
    const color = colors[card.category] ?? '#e5395a';
    const hang = tetHang(card.shape, occasion, boxes);
    node.userData.hang = hang ?? card.shape;
    const g = cardMesh(card, color, photos, pending, hang);
    const mats = [...new Set(g.children.map((m) => (m as THREE.Mesh).material as Lit))];
    for (const m of mats) {
      m.transparent = true;
      m.userData.color = m.color.clone();
      m.userData.emissive = m.emissiveIntensity;
    }
    g.position.y = -0.22;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0, -0.22, -0.05);
    halo.raycast = () => {};
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.y = -0.22;
    sway.add(string, g, halo, hit);
    node.add(sway);
    group.add(node);
    // on the red and gold of Tết a full halo would wash the card out
    return { card, node, sway, body: g, halo, mats, phase: i * 1.3, glow: hang ? 0.3 : 1 };
  });

  const update = (time: number, view: CardView) => {
    for (const n of nodes) {
      const opened = view.opened.has(n.card.id);
      const active = view.hoverId === n.card.id || view.focusId === n.card.id;
      const pulse = opened ? 0 : (Math.sin(time * 3.2 + n.phase) + 1) / 2;
      const look = cardLook(opened, active, pulse);
      n.sway.rotation.z = Math.sin(time * 1.4 + n.phase) * (view.openMode && !opened ? 0.16 : 0.07);
      n.body.scale.setScalar((view.openMode ? 1.18 : 1) + pulse * 0.14 + (active ? 0.25 : 0));
      for (const m of n.mats) {
        m.color.copy(m.userData.color as THREE.Color).multiplyScalar(look.shade);
        m.opacity = look.opacity;
        if (m.emissiveIntensity !== undefined) m.emissiveIntensity = (m.userData.emissive as number) * look.emissive;
      }
      n.halo.scale.setScalar(look.haloSize);
      n.halo.material.opacity = look.halo * n.glow;
    }
  };
  const move = (id: string, pos: Card['pos']) => {
    const n = nodes.find((x) => x.card.id === id);
    if (!n) return;
    n.node.position.set(...pointOnTree(style, pos, 0.2));
    n.node.position.y += 0.22;
    n.node.rotation.y = pos.a;
  };
  return { group, update, move, ready: Promise.all(pending).then(() => {}) };
}
