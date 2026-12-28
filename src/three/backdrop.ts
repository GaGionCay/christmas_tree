/**
 * The scenery far behind the tree: a snowy village at Noel, rooftops and mountains at Tết and New Year,
 * with lanterns rising into the sky. Low-poly and merged by material, so it costs few draw calls.
 * Nothing in it can be tapped.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Occasion } from '../types';
import { occasionLook } from '../lib/occasion';
import { collector, finished, groundAt, halo, mist, place, random } from './scenery';
import { addNoelHouses } from './noelVillage';
import { buildVillage } from './village';

/** A rolling ridge all round, the far edge of the land. */
function ridge(radius: number, base: number, swing: number, phase: number) {
  const geo = new THREE.CylinderGeometry(radius, radius, 1, 128, 1, true);
  const at = geo.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const a = Math.atan2(at.getX(i), at.getZ(i));
    const top = base + swing * (Math.sin(a * 7 + phase) * 0.6 + Math.sin(a * 13 + phase * 2) * 0.4);
    at.setY(i, at.getY(i) > 0 ? top : -1);
  }
  return geo;
}

export function buildBackdrop(occasion?: Occasion, lite = false) {
  if (occasion === 'tet') return buildVillage(lite);
  const { scenery } = occasionLook(occasion);
  const tet = scenery.style === 'festival';
  const rand = random(7);
  const group = new THREE.Group();
  const assets: string[] = [];
  const updates: ((time: number) => void)[] = [];

  const { put, into } = collector();
  // a little of its own colour, so the far side of things stays pastel instead of going black
  const solid = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.95, flatShading: true, ...extra });
  const light = (color: string) => new THREE.MeshBasicMaterial({ color });
  // ground
  const ground = new THREE.RingGeometry(0.1, 52, 64, 16);
  ground.rotateX(-Math.PI / 2);
  const spot = ground.attributes.position;
  for (let i = 0; i < spot.count; i++) spot.setY(i, groundAt(spot.getX(i), spot.getZ(i)));
  ground.computeVertexNormals();
  group.add(new THREE.Mesh(ground, solid(scenery.ground)));
  assets.push(tet ? 'hills' : 'snow-hills');

  const chimneys: THREE.Vector3[] = [];
  if (!tet) {
    chimneys.push(...addNoelHouses(group, put, lite).chimneys);
    assets.push('cottages', 'two-storey-houses', 'warm-windows', 'festoon-lights');
    // mist between the near huddles and the far ones
    group.add(mist(new THREE.Color(scenery.haze![0]), 28.5, 2.6, 0.45));
    assets.push('ground-mist');
  } else {
    // houses, all round: the camera can orbit the whole way
    const walls = scenery.walls.map((c) => solid(c));
    const roof = solid(scenery.roof), trim = solid(scenery.trim), window_ = light('#ffc46a'), glow = light('#ff5a3c');
    // a near ring of houses, and smaller ones behind it. Both stay outside the furthest the camera zooms
    const near = lite ? 12 : 22, far = lite ? 0 : 14;
    const eaves: THREE.Vector3[] = [];
    const chimneys: THREE.Vector3[] = [];
    for (let i = 0; i < near + far; i++) {
      const front = i < near;
      const a = front ? (i / near) * Math.PI * 2 + rand() * 0.14 : ((i - near) / far) * Math.PI * 2 + rand() * 0.3;
      const r = front ? 21.5 + rand() * 3 : 29 + rand() * 5;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const w = 2.3 + rand() * 1.1, h = 1.4 + rand() * 0.8, d = 1.8 + rand() * 0.6;
      // the front faces the tree
      const at = place(x, groundAt(x, z), z, a + Math.PI, front ? 1.25 : 1);
      const part = (mat: THREE.Material, geo: THREE.BufferGeometry, px: number, py: number, pz: number, turn = 0) =>
        put(mat, geo, at.clone().multiply(place(px, py, pz, turn)));
      part(walls[i % walls.length], new THREE.BoxGeometry(w, h, d), 0, h / 2, 0);
      {
        // every other house is two storeys, with a second roof
        if (i % 2 === 0) {
          part(walls[i % walls.length], new THREE.BoxGeometry(w * 0.6, 0.7, d * 0.6), 0, h + 1.1, 0);
          const upper = new THREE.ConeGeometry(1, 0.8, 4);
          upper.rotateY(Math.PI / 4);
          upper.scale(w * 0.62, 1, d * 0.62);
          part(roof, upper, 0, h + 1.85, 0);
          part(window_, new THREE.PlaneGeometry(0.34, 0.3), 0, h + 1.15, d * 0.3 + 0.02);
        }
        // a hipped roof with upturned corners
        const hip = new THREE.ConeGeometry(1, 1.1, 4);
        hip.rotateY(Math.PI / 4);
        hip.scale(w * 0.95, 1, d * 0.95);
        part(roof, hip, 0, h + 0.55, 0);
        part(trim, new THREE.BoxGeometry(w * 0.55, 0.12, 0.16), 0, h + 1.08, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const tip = new THREE.ConeGeometry(0.11, 0.6, 4);
          tip.rotateZ(-sx * 1);
          part(trim, tip, sx * w * 0.68, h + 0.16, sz * d * 0.66);
        }
        for (const sx of [-1, 1]) {
          const lantern = new THREE.IcosahedronGeometry(0.2, 1);
          lantern.scale(1, 0.85, 1);
          part(glow, lantern, sx * w * 0.42, h - 0.28, d / 2 + 0.22);
        }
      }
      for (const sx of [-1, 1]) part(window_, new THREE.PlaneGeometry(0.42, 0.46), sx * w * 0.27, h * 0.56, d / 2 + 0.02);
      part(roof, new THREE.PlaneGeometry(0.36, 0.7), 0, 0.35, d / 2 + 0.02);
      if (front) eaves.push(new THREE.Vector3(0, h + 0.2, d / 2 + 0.25).applyMatrix4(at));
    }
    assets.push('rooftops', 'red-lanterns');

    // festoon lights sagging from house to house
    const bulb = light('#ffd58a');
    for (let i = 0; i < eaves.length; i++) {
      const from = eaves[i], to = eaves[(i + 1) % eaves.length];
      if (from.distanceTo(to) > 13) continue;
      for (let k = 1; k < 10; k++) {
        const p = from.clone().lerp(to, k / 10);
        put(bulb, new THREE.OctahedronGeometry(0.09), place(p.x, p.y - Math.sin((k / 10) * Math.PI) * 0.8, p.z));
      }
    }
    assets.push('festoon-lights');
  }

  // two hazy ridges close the horizon
  scenery.mountains.forEach((color, i) => {
    const layer = new THREE.Mesh(ridge(50 - i * 8, 5.6 - i * 2.6, 1.9 - i * 0.6, i * 2.1 + 1), new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: false }));
    group.add(layer);
  });
  assets.push('mountains');
  if (!tet) {
    // firs heavy with snow
    // darker firs among the houses, paler ones lost in the haze behind them
    const layers = [{ tone: '#53707f', from: 25, to: 30, count: lite ? 14 : 28, size: 0.8 }, { tone: '#8d93b4', from: 33, to: 39, count: lite ? 14 : 32, size: 1.3 }];
    const snow = solid(scenery.trim);
    for (const layer of layers) {
      const fir = solid(layer.tone);
      for (let i = 0; i < layer.count; i++) {
        const a = ((i + rand() * 0.8) / layer.count) * Math.PI * 2, r = layer.from + rand() * (layer.to - layer.from), s = layer.size * (0.75 + rand() * 0.6);
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        const at = place(x, groundAt(x, z), z, rand() * 3, s);
        for (const [y, rad] of [[0.8, 0.75], [1.45, 0.56], [2.05, 0.37]]) {
          put(fir, new THREE.ConeGeometry(rad, 1.1, 7), at.clone().multiply(place(0, y, 0)));
          put(snow, new THREE.ConeGeometry(rad * 0.62, 0.62, 7), at.clone().multiply(place(0, y + 0.26, 0)));
        }
      }
    }
    assets.push('fir-trees');
  }

  into(group, (list) => mergeGeometries(list));

  const dummy = new THREE.Object3D();
  if (chimneys.length) {
    const puffs = 5;
    const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: '#e8d8ee', transparent: true, opacity: 0.34, depthWrite: false }), chimneys.length * puffs);
    smoke.frustumCulled = false;
    const rise = (time: number) => {
      chimneys.forEach((c, i) => {
        for (let k = 0; k < puffs; k++) {
          const age = (time * 0.07 + k / puffs + i * 0.13) % 1;
          dummy.position.set(c.x + age * 0.8 + Math.sin(age * 5 + i) * 0.15, c.y + age * 2.2, c.z);
          // swelling from nothing and thinning away again
          dummy.scale.setScalar(Math.sin(Math.min(1, age * 1.15) * Math.PI) * (0.5 + age));
          dummy.updateMatrix();
          smoke.setMatrixAt(i * puffs + k, dummy.matrix);
        }
      });
      smoke.instanceMatrix.needsUpdate = true;
    };
    rise(0);
    updates.push(rise);
    group.add(smoke);
    assets.push('chimney-smoke');
  }

  // lanterns rising, turning and pulsing
  {
    const n = lite ? 12 : 32;
    const lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.27, 0.68, 8), new THREE.MeshBasicMaterial({ fog: false }), n);
    lanterns.frustumCulled = false;
    const tones = scenery.lanterns.map((c) => new THREE.Color(c));
    const all = Array.from({ length: n }, (_, i) => ({
      a: (i / n) * Math.PI * 2 + rand() * 0.3, r: 17 + rand() * 15, from: rand(), speed: 0.01 + rand() * 0.018, size: 0.8 + rand() * 0.9, p: rand() * 6,
    }));
    const tint = new THREE.Color();
    const glows = new THREE.BufferGeometry();
    glows.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    glows.setAttribute('color', new THREE.BufferAttribute(new Float32Array(all.flatMap((_, i) => tones[i % tones.length].toArray())), 3));
    const halos = new THREE.Points(glows, new THREE.PointsMaterial({ map: halo() ?? null, size: 4.2, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    halos.frustumCulled = false;
    const float = (time: number) => {
      all.forEach((l, i) => {
        const k = (l.from + time * l.speed) % 1;
        const a = l.a + Math.sin(time * 0.15 + l.p) * 0.06;
        dummy.position.set(Math.sin(a) * l.r, 3.5 + k * 11, Math.cos(a) * l.r);
        glows.attributes.position.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z);
        dummy.rotation.set(Math.sin(time * 0.7 + l.p) * 0.08, time * 0.3 + l.p, 0);
        dummy.scale.setScalar(l.size);
        dummy.updateMatrix();
        lanterns.setMatrixAt(i, dummy.matrix);
        lanterns.setColorAt(i, tint.copy(tones[i % tones.length]).multiplyScalar(0.88 + Math.sin(time * 1.6 + l.p) * 0.12));
      });
      lanterns.instanceMatrix.needsUpdate = true;
      lanterns.instanceColor!.needsUpdate = true;
      glows.attributes.position.needsUpdate = true;
    };
    float(0);
    updates.push(float);
    group.add(lanterns, halos);
    assets.push(tet ? 'paper-lanterns' : 'sky-lanterns');
  }

  // two sleepers on the snow beside the tree
  if (!tet) {
    const sleeper = (kind: 'polar-bear' | 'kitten', coat: string, angle: number) => {
      const pet = new THREE.Group();
      pet.name = kind;
      const fur = solid(coat, { flatShading: false }), dark = solid('#3a2c3c');
      const ball = (mat: THREE.Material, r: number, x: number, y: number, z: number, sy = 1, sz = 1) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
        m.position.set(x, y, z);
        m.scale.set(1, sy, sz);
        pet.add(m);
        return m;
      };
      ball(fur, 0.28, -0.08, 0.17, 0, 0.7, 0.85);
      ball(fur, 0.16, 0.2, 0.15, 0.12);
      for (const s of [-1, 1]) {
        if (kind === 'kitten') {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), fur);
          ear.position.set(0.2 + s * 0.09, 0.3, 0.11);
          ear.rotation.z = -s * 0.35;
          pet.add(ear);
        } else ball(fur, 0.05, 0.2 + s * 0.11, 0.28, 0.1);
        // closed eyes
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), dark);
        eye.position.set(0.2 + s * 0.06, 0.17, 0.275);
        pet.add(eye);
      }
      ball(dark, 0.022, 0.2, 0.12, 0.28);
      if (kind === 'kitten') {
        const tail = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 20, Math.PI), fur);
        tail.rotation.x = -Math.PI / 2;
        tail.position.set(-0.12, 0.07, 0.05);
        pet.add(tail);
      }
      pet.position.set(Math.sin(angle) * 2.02, 0, Math.cos(angle) * 2.02);
      pet.rotation.y = angle * 0.4;
      // breathing
      updates.push((time) => { pet.scale.y = 1 + Math.sin(time * 1.3 + angle) * 0.045; });
      group.add(pet);
      assets.push(kind);
    };
    sleeper('polar-bear', '#ddd8ea', -1.55);
    sleeper('kitten', '#f2e3d6', 1.25);
    // little candle lanterns standing on the snow
    const frame = solid('#8a5a3c'), flame = light('#ffd27a');
    for (const angle of [-0.95, 1.8]) {
      const lamp = new THREE.Group();
      const piece = (mat: THREE.Material, geo: THREE.BufferGeometry, y: number) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.y = y;
        lamp.add(m);
      };
      piece(frame, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 6), 0.025);
      piece(flame, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 6), 0.16);
      piece(frame, new THREE.ConeGeometry(0.14, 0.11, 6), 0.33);
      lamp.position.set(Math.sin(angle) * 2.02, 0, Math.cos(angle) * 2.02);
      group.add(lamp);
    }
    assets.push('candle-lanterns');
  }

  return finished(group, updates, { style: scenery.style, assets });
}
