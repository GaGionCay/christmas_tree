/**
 * Bodies, bases and ornaments of the non-pine archetypes. Plain geometry with PBR materials, seeded so
 * that a tree always looks the same. Cards and lights are placed by lib/layout, so each body stays
 * inside `radiusAt` for its archetype.
 */
import * as THREE from 'three';
import type { Archetype, Decor } from '../types';
import { BOTTOM_Y, STEPS, TOP_Y, pointOnTree, radiusAt, yAt } from '../lib/layout';
import { ARCHETYPES, type Silhouette } from '../lib/archetypes';
import { GIFT_SLOTS } from '../lib/gifts';
import { createGiftSet, type GiftPaint } from './gifts';
import { buildFestive, type Festive } from './festive';

type Kind = Exclude<Archetype, 'classic_pine'>;
type Mat = THREE.MeshStandardMaterial;

export function buildArchetype(kind: Extract<Silhouette, Kind>, colors: string[], decor: Decor[], tone: string | undefined, rand: () => number, paint: GiftPaint = [], envelopes = false, under: { lixi?: boolean; slots?: readonly number[] } = {}) {
  const group = new THREE.Group();
  const lit: { m: Mat; color: THREE.Color; emissive: number }[] = [];
  const mat = (color: THREE.ColorRepresentation, p: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...p });
    lit.push({ m, color: m.color.clone(), emissive: m.emissiveIntensity });
    return m;
  };
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group, name = '') => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.name = name;
    parent.add(m);
    return m;
  };
  const flat = (mesh: THREE.Mesh) => { mesh.rotation.x = Math.PI / 2; return mesh; };
  const body = tone ?? ARCHETYPES[kind].colors.foliage;
  const accent = (i: number) => colors[i % colors.length];
  /** Spreads n things over the surface by the golden angle. */
  const spread = (n: number, out: number, place: (p: [number, number, number], a: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + 1;
      place(pointOnTree(kind, { h: 0.05 + (i / n) * 0.8, a }, out), a, i);
    }
  };
  const ground = (color: string, p: THREE.MeshStandardMaterialParameters = {}) =>
    add(new THREE.CylinderGeometry(2.25, 2.4, 0.1, 48), mat(color, { roughness: 0.95, ...p }), 0, -0.05);
  const boxes = createGiftSet((under.lixi ?? envelopes) ? paint : undefined, under.slots);
  /** Moving parts, such as falling snow. */
  const moving: ((time: number) => void)[] = [];
  const wrapOf = (i: number) => paint[i]?.color ?? accent(i);
  const ribbon = (i: number, fallback: Mat) => (paint[i]?.ribbon ? mat(paint[i]!.ribbon!, { roughness: 0.45 }) : fallback);
  /** The part of a gift that lifts when it is opened; its meshes are placed relative to `y`. */
  const lidOf = (parent: THREE.Object3D, y: number) => {
    const lid = new THREE.Group();
    lid.name = 'lid';
    lid.position.y = y;
    parent.add(lid);
    return lid;
  };
  const gifts = (make: (size: number, i: number) => THREE.Object3D, place?: (i: number) => [number, number]) => {
    if (!decor.includes('gifts')) return;
    for (let i = 0; i < GIFT_SLOTS; i++) {
      const a = -1.15 + i * 0.47 + (i > 2 ? 0.2 : -0.2);
      const size = 0.24 + rand() * 0.14;
      const item = make(size, i);
      const [x, z] = place?.(i) ?? [Math.sin(a) * 1.9, Math.cos(a) * 1.9];
      item.position.set(x, 0, z);
      boxes.add(i, item, size);
    }
  };

  /** A toothed wheel lying flat, with a hole in the middle. */
  const gearGeo = (radius: number, thick: number, teeth: number) => {
    const shape = new THREE.Shape();
    const root = radius * 0.84;
    for (let i = 0; i < teeth; i++) {
      for (const [at, r] of [[0, root], [0.16, radius], [0.46, radius], [0.62, root]]) {
        const a = ((i + at) / teeth) * Math.PI * 2;
        shape[i || at ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.16, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
    geo.center();
    return geo;
  };

  if (kind === 'mechanical_gear') {
    // brushed steel, copper and dark iron
    const steel = mat(body, { metalness: 0.82, roughness: 0.38 });
    const copper = mat('#b8733f', { metalness: 0.85, roughness: 0.3 });
    const iron = mat('#2b3038', { metalness: 0.7, roughness: 0.55 });
    const glow = mat(accent(0), { emissive: accent(0), emissiveIntensity: 0.9, roughness: 0.3 });
    ground('#3a404b', { metalness: 0.6, roughness: 0.6 });
    add(new THREE.CylinderGeometry(0.7, 0.85, 0.55, 8), iron, 0, 0.28);
    flat(add(new THREE.TorusGeometry(0.78, 0.05, 8, 8), copper, 0, 0.3));
    add(new THREE.CylinderGeometry(0.14, 0.17, TOP_Y - 0.3, 12), iron, 0, (TOP_Y + 0.3) / 2);
    const radii = STEPS.mechanical_gear;
    radii.forEach((r, i) => {
      const y = yAt((i + 0.5) / radii.length);
      const gear = flat(add(gearGeo(r, 0.22, 10 + Math.round(r * 8)), i % 2 ? copper : steel, 0, y, 0, group, 'tier'));
      gear.rotation.z = i * 0.21;
      flat(add(new THREE.TorusGeometry(r * 0.62, 0.035, 8, 40), i % 2 ? steel : copper, 0, y + 0.14));
      flat(add(new THREE.TorusGeometry(0.2, 0.05, 8, 24), glow, 0, y + 0.16));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + i;
        add(new THREE.SphereGeometry(0.038, 8, 6), iron, Math.sin(a) * r * 0.72, y + 0.14, Math.cos(a) * r * 0.72);
      }
    });
    // conduits climbing around the core
    for (const [turn, m] of [[0, copper], [Math.PI, steel]] as const) {
      const path = Array.from({ length: 80 }, (_, i) => {
        const h = i / 80, a = h * Math.PI * 5 + turn, r = 0.62 * (1 - h) + 0.2;
        return new THREE.Vector3(Math.sin(a) * r, yAt(h), Math.cos(a) * r);
      });
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 200, 0.035, 8), m);
    }
    if (decor.includes('baubles')) {
      spread(24, 0.04, ([x, y, z], a, i) => {
        const cog = add(gearGeo(0.11 + rand() * 0.04, 0.045, 8), mat(accent(i), { metalness: 0.8, roughness: 0.28 }), x, y, z, group, 'ornament');
        cog.rotation.y = a;
      });
    }
    if (decor.includes('ribbons')) {
      radii.forEach((r, i) => flat(add(new THREE.TorusGeometry(r * 0.9, 0.028, 8, 48), mat(accent(1), { metalness: 0.7, roughness: 0.25, emissive: accent(1), emissiveIntensity: 0.25 }), 0, yAt((i + 0.5) / radii.length) - 0.18)));
    }
    if (decor.includes('snowflakes')) {
      const spark = mat('#fff2c4', { emissive: '#ffb347', emissiveIntensity: 1.3 });
      spread(22, 0.16, ([x, y, z]) => add(new THREE.TetrahedronGeometry(0.045), spark, x, y + 0.12, z));
    }
    gifts((size, i) => {
      const crate = new THREE.Group();
      const trim = ribbon(i, iron);
      add(new THREE.BoxGeometry(size, size, size), mat(wrapOf(i), { metalness: 0.65, roughness: 0.45 }), 0, size / 2, 0, crate);
      add(new THREE.BoxGeometry(size * 1.06, size * 0.1, size * 1.06), trim, 0, size * 0.18, 0, crate);
      const lid = lidOf(crate, size);
      add(new THREE.BoxGeometry(size * 1.08, size * 0.12, size * 1.08), trim, 0, 0.02 * size, 0, lid);
      crate.rotation.y = i;
      return crate;
    });
  } else if (kind === 'pastry_cake') {
    // soft sponge, satin icing
    const sponge = mat(body, { roughness: 0.92 });
    const cream = mat('#d9cabb', { roughness: 0.62 });
    const jam = mat(accent(0), { roughness: 0.25 });
    const china = mat('#8f98ad', { roughness: 0.5, metalness: 0.15 });
    ground('#7d6660');
    // the cake stand
    add(new THREE.CylinderGeometry(0.34, 0.66, 0.5, 32), china, 0, 0.25);
    add(new THREE.CylinderGeometry(2.05, 1.95, 0.12, 64), china, 0, BOTTOM_Y - 0.1);
    const radii = STEPS.pastry_cake;
    radii.forEach((r, i) => {
      const y0 = yAt(i / radii.length), y1 = yAt((i + 1) / radii.length), h = y1 - y0;
      add(new THREE.CylinderGeometry(r, r, h - 0.1, 56), sponge, 0, y0 + (h - 0.1) / 2, 0, group, 'tier');
      flat(add(new THREE.TorusGeometry(r, 0.03, 8, 64), jam, 0, y0 + h * 0.4));
      add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.14, 56), cream, 0, y1 - 0.07);
      flat(add(new THREE.TorusGeometry(r + 0.02, 0.06, 10, 64), cream, 0, y1 - 0.02));
      // frosting running down from the rim
      const drips = Math.round(r * 16);
      for (let k = 0; k < drips; k++) {
        const a = (k / drips) * Math.PI * 2, len = 0.08 + rand() * 0.24;
        add(new THREE.CapsuleGeometry(0.055, len, 4, 8), cream, Math.sin(a) * (r + 0.02), y1 - 0.12 - len / 2, Math.cos(a) * (r + 0.02), group, 'frosting');
      }
      // piped rosettes and a cherry on alternate ones
      const dollops = Math.round(r * 9);
      for (let k = 0; k < dollops; k++) {
        const a = (k / dollops) * Math.PI * 2 + i, x = Math.sin(a) * (r - 0.13), z = Math.cos(a) * (r - 0.13);
        add(new THREE.ConeGeometry(0.1, 0.16, 10), cream, x, y1 + 0.08, z);
        if (k % 2 === 0) add(new THREE.SphereGeometry(0.055, 12, 10), jam, x, y1 + 0.19, z);
      }
    });
    if (decor.includes('baubles')) {
      // macarons
      spread(26, 0.0, ([x, y, z], a, i) => {
        const macaron = new THREE.Group();
        const shell = mat(accent(i), { roughness: 0.55 });
        for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.1, 16, 10), shell, 0, s * 0.032, 0, macaron).scale.y = 0.45;
        add(new THREE.CylinderGeometry(0.092, 0.092, 0.03, 16), cream, 0, 0, 0, macaron);
        macaron.position.set(x, y, z);
        macaron.rotation.set(Math.PI / 2, a, 0, 'YXZ');
        macaron.name = 'ornament';
        group.add(macaron);
      });
    }
    if (decor.includes('ribbons')) {
      // piped swags around each tier
      radii.forEach((r, i) => {
        const y = yAt((i + 0.66) / radii.length);
        const path = Array.from({ length: 120 }, (_, k) => {
          const a = (k / 120) * Math.PI * 2;
          return new THREE.Vector3(Math.sin(a) * (r + 0.04), y - Math.abs(Math.sin(a * 5)) * 0.16, Math.cos(a) * (r + 0.04));
        });
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true), 240, 0.025, 6, true), mat(accent(1), { roughness: 0.4 }));
      });
    }
    if (decor.includes('snowflakes')) {
      spread(60, 0.02, ([x, y, z], a, i) => {
        const sprinkle = add(new THREE.CapsuleGeometry(0.014, 0.06, 2, 6), mat(accent(i), { roughness: 0.3 }), x, y + (rand() - 0.5) * 0.3, z);
        sprinkle.rotation.set(rand() * 3, a, rand() * 3);
      });
    }
    gifts((size, i) => {
      const cupcake = new THREE.Group();
      add(new THREE.CylinderGeometry(size * 0.52, size * 0.38, size * 0.6, 14), mat(wrapOf(i), { roughness: 0.7 }), 0, size * 0.3, 0, cupcake);
      const lid = lidOf(cupcake, size * 0.6);
      add(new THREE.SphereGeometry(size * 0.55, 16, 10), cream, 0, size * 0.02, 0, lid).scale.y = 0.6;
      add(new THREE.ConeGeometry(size * 0.32, size * 0.45, 12), cream, 0, size * 0.35, 0, lid);
      add(new THREE.SphereGeometry(size * 0.14, 10, 8), ribbon(i, jam), 0, size * 0.6, 0, lid);
      return cupcake;
    });
  } else if (kind === 'candy_spiral') {
    // glossy boiled sugar
    const sugar = { roughness: 0.42, metalness: 0.05 };
    ground('#80596f');
    add(new THREE.CylinderGeometry(0.5, 0.36, 0.55, 32), mat(accent(0), sugar), 0, 0.28);
    const geo = new THREE.CylinderGeometry(0.05, 1.55, TOP_Y - BOTTOM_Y, 128, 96, true);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const tints = new Float32Array(pos.count * 3);
    const dark = new THREE.Color(body), light = new THREE.Color('#cfc3c0');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const turn = (Math.atan2(x, z) / (Math.PI * 2)) * 8 + y * 2.2;
      const ridge = 1 + 0.07 * Math.cos(turn * Math.PI * 2);
      pos.setXYZ(i, x * ridge, y, z * ridge);
      (Math.cos(turn * Math.PI) > 0 ? dark : light).toArray(tints, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    geo.computeVertexNormals();
    add(geo, mat('#ffffff', { ...sugar, vertexColors: true, side: THREE.DoubleSide }), 0, (TOP_Y + BOTTOM_Y) / 2, 0, group, 'tier');
    if (decor.includes('baubles')) {
      // lollipops
      const stick = mat('#fdfaf2', { roughness: 0.5 });
      spread(22, 0.08, ([x, y, z], a, i) => {
        const pop = new THREE.Group();
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), stick, 0, -0.13, 0, pop);
        flat(add(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 24), mat(accent(i), sugar), 0, 0, 0, pop));
        add(new THREE.TorusGeometry(0.06, 0.012, 6, 24), stick, 0, 0, 0.028, pop);
        pop.position.set(x, y, z);
        pop.rotation.y = a;
        pop.name = 'ornament';
        group.add(pop);
      });
    }
    if (decor.includes('ribbons')) {
      const path = Array.from({ length: 160 }, (_, i) => {
        const h = (i / 160) * 0.9;
        return new THREE.Vector3(...pointOnTree(kind, { h, a: -h * Math.PI * 7 }, 0.04));
      });
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 320, 0.035, 8), mat(accent(1), sugar));
    }
    if (decor.includes('snowflakes')) {
      const drop = mat('#ffffff', { ...sugar, emissive: '#ffd1e4', emissiveIntensity: 0.5 });
      spread(34, 0.06, ([x, y, z]) => add(new THREE.SphereGeometry(0.035, 10, 8), drop, x, y, z));
    }
    gifts((size, i) => {
      const sweet = new THREE.Group();
      const wrap = mat(wrapOf(i), sugar);
      const ends = ribbon(i, wrap);
      const lid = lidOf(sweet, size * 0.42);
      add(new THREE.SphereGeometry(size * 0.42, 18, 12), wrap, 0, 0, 0, lid);
      for (const s of [-1, 1]) add(new THREE.ConeGeometry(size * 0.28, size * 0.4, 10), ends, s * size * 0.55, 0, 0, lid).rotation.z = s * (Math.PI / 2);
      sweet.rotation.y = i;
      return sweet;
    });
  } else if (kind === 'minimal_bonsai') {
    // matte clay, bark and leaves
    const bark = mat('#6b4a32', { roughness: 0.95 });
    const clay = mat('#3d5a66', { roughness: 0.55 });
    const leaves = [0, -0.06, 0.07].map((l) => mat(new THREE.Color(body).offsetHSL(0, 0, l), { roughness: 0.9, flatShading: true }));
    ground('#76705f');
    add(new THREE.BoxGeometry(1.9, 0.36, 1.2), clay, 0, 0.26);
    add(new THREE.BoxGeometry(2.02, 0.07, 1.32), clay, 0, 0.47);
    for (const x of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.22, 0.09, 1.1), clay, x, 0.045);
    const trunk = new THREE.CatmullRomCurve3([[0, 0.45, 0], [-0.3, 1.5, 0.05], [0.12, 2.6, -0.08], [0.22, 3.4, 0], [0, 4.45, 0]].map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(trunk, 60, 0.13, 10), bark);
    [[0.2, 1.5], [0.53, 1.15], [0.86, 0.75]].forEach(([h, r], i) => {
      const y = yAt(h);
      const from = trunk.getPoint((y - 0.45) / 4);
      const branch = new THREE.CatmullRomCurve3([from, new THREE.Vector3((i % 2 ? 1 : -1) * r * 0.5, y - 0.05, 0.1)]);
      add(new THREE.TubeGeometry(branch, 8, 0.055, 6), bark);
      const pad = new THREE.Group();
      pad.name = 'tier';
      for (let k = 0; k < 34; k++) {
        const a = k * 2.39996, d = Math.sqrt(k / 34) * r * 0.74;
        const clump = add(new THREE.IcosahedronGeometry(r * (0.2 + rand() * 0.08), 1), leaves[k % 3], Math.sin(a) * d, y + (1 - d / r) * 0.14 + (rand() - 0.5) * 0.1, Math.cos(a) * d, pad);
        clump.scale.y = 0.5;
      }
      group.add(pad);
    });
    for (const [x, z, s] of [[-0.55, 0.3, 0.14], [0.6, -0.2, 0.1], [0.35, 0.35, 0.08]]) add(new THREE.DodecahedronGeometry(s), mat('#8b8f8a', { roughness: 1, flatShading: true }), x, 0.55, z);
    if (decor.includes('baubles')) {
      // blossoms
      spread(16, 0.02, ([x, y, z], _, i) => add(new THREE.IcosahedronGeometry(0.065, 0), mat(accent(i), { roughness: 0.7, emissive: accent(i), emissiveIntensity: 0.2 }), x, y, z, group, 'ornament'));
    }
    if (decor.includes('ribbons')) {
      // paper lanterns
      spread(8, 0.02, ([x, y, z]) => {
        add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 4), bark, x, y + 0.02, z);
        add(new THREE.SphereGeometry(0.09, 14, 10), mat(accent(0), { emissive: accent(0), emissiveIntensity: 0.6 }), x, y - 0.14, z).scale.y = 1.25;
      });
    }
    if (decor.includes('snowflakes')) {
      const petal = mat('#fde4ea', { roughness: 0.8 });
      for (let i = 0; i < 40; i++) {
        const a = rand() * Math.PI * 2, d = 0.6 + rand() * 1.4;
        flat(add(new THREE.CircleGeometry(0.035, 6), petal, Math.sin(a) * d, i < 14 ? 0.012 : 0.7 + rand() * 3.6, Math.cos(a) * d));
      }
    }
    gifts((size, i) => {
      const stone = new THREE.Group();
      add(new THREE.BoxGeometry(size, size * 0.6, size), mat(wrapOf(i), { roughness: 0.9 }), 0, size * 0.3, 0, stone);
      add(new THREE.BoxGeometry(size * 1.02, size * 0.62, size * 0.1), ribbon(i, mat('#f4efe2', { roughness: 0.9 })), 0, size * 0.3, 0, stone);
      const lid = lidOf(stone, size * 0.6);
      add(new THREE.BoxGeometry(size * 1.08, size * 0.14, size * 1.08), mat(wrapOf(i), { roughness: 0.9 }), 0, size * 0.07, 0, lid);
      stone.rotation.y = i;
      return stone;
    });
  } else if (kind === 'aurora_crystal') {
    // translucent, lit from within
    const crystal = (color: THREE.ColorRepresentation) => mat(color, {
      roughness: 0.08, metalness: 0.25, flatShading: true, transparent: true, opacity: 0.82, emissive: color, emissiveIntensity: 0.38,
    });
    const shades = [crystal(body), crystal(colors[0]), crystal(ARCHETYPES.aurora_crystal.colors.lights)];
    const rock = mat('#2a3350', { roughness: 0.95, flatShading: true });
    ground('#27324e', { roughness: 0.7, metalness: 0.3 });
    add(new THREE.DodecahedronGeometry(1.15), rock, 0, 0.25).scale.y = 0.55;
    const spire = (a: number, out: number, radius: number, top: number, lean: number, material: Mat) => {
      const g = new THREE.Group();
      const length = top - 0.55, tip = radius * 2.2;
      add(new THREE.CylinderGeometry(radius, radius * 0.75, length - tip, 6), material, 0, (length - tip) / 2, 0, g);
      add(new THREE.ConeGeometry(radius, tip, 6), material, 0, length - tip / 2, 0, g);
      g.position.set(Math.sin(a) * out, 0.55, Math.cos(a) * out);
      g.rotation.set(lean, a, 0, 'YXZ');
      g.name = 'tier';
      group.add(g);
    };
    spire(0, 0, 0.42, TOP_Y, 0, shades[0]);
    for (let i = 0; i < 5; i++) spire((i / 5) * Math.PI * 2 + 0.4, 0.4, 0.24, 3.1 + rand() * 0.7, 0.17, shades[(i % 2) + 1]);
    for (let i = 0; i < 7; i++) spire((i / 7) * Math.PI * 2, 0.8, 0.2, 1.9 + rand() * 0.7, 0.35, shades[i % 3]);
    if (decor.includes('baubles')) {
      // floating shards
      spread(30, 0.0, ([x, y, z], a, i) => {
        const shard = add(new THREE.OctahedronGeometry(0.075), crystal(accent(i)), x, y, z, group, 'ornament');
        shard.scale.y = 1.7;
        shard.rotation.y = a;
      });
    }
    if (decor.includes('ribbons')) {
      // aurora bands
      [0.22, 0.45, 0.68].forEach((h, i) => {
        const r = radiusAt(kind, h) + 0.05;
        const path = Array.from({ length: 90 }, (_, k) => {
          const a = (k / 90) * Math.PI * 2;
          return new THREE.Vector3(Math.sin(a) * r, yAt(h) + Math.sin(a * 3 + i) * 0.2, Math.cos(a) * r);
        });
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true), 180, 0.02, 6, true), mat(accent(i), { emissive: accent(i), emissiveIntensity: 1.1 }));
      });
    }
    if (decor.includes('snowflakes')) {
      const dust = mat('#ffffff', { emissive: '#cfe9ff', emissiveIntensity: 1 });
      spread(36, 0.2, ([x, y, z]) => add(new THREE.OctahedronGeometry(0.03), dust, x, y + (rand() - 0.5) * 0.4, z));
    }
    gifts((size, i) => {
      const g = new THREE.Group();
      const lid = lidOf(g, size * 0.6);
      add(new THREE.OctahedronGeometry(size * 0.6), crystal(wrapOf(i)), 0, 0, 0, lid);
      // a crystal has no ribbon unless one was asked for
      if (paint[i]?.ribbon) flat(add(new THREE.TorusGeometry(size * 0.45, size * 0.06, 8, 24), crystal(paint[i]!.ribbon!), 0, 0, 0, lid));
      g.rotation.y = i;
      return g;
    });
  } else {
    buildFestive(kind satisfies Festive, { group, mat, add, flat, body: tone, accent, decor, rand, ground, moving, gifts, wrapOf, ribbon, lidOf, tet: envelopes });
  }

  return {
    group,
    gifts: boxes,
    foliage: group as THREE.Object3D,
    update(time: number, still: boolean) {
      if (!still) for (const move of moving) move(time);
    },
    setDim(k: number) {
      for (const d of lit) {
        d.m.color.copy(d.color).multiplyScalar(k);
        d.m.emissiveIntensity = d.emissive * k;
      }
    },
  };
}
