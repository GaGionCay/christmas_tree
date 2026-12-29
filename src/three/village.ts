/**
 * The village behind the tree at Tết and New Year: a lunar town on its terraces, hills fading into mist,
 * lamplight pooling on the ground and paper lanterns rising.
 */
import * as THREE from 'three';
import type { Occasion } from '../types';
import { occasionLook } from '../lib/occasion';
import { buildLunarTown } from './lunarTown';
import { fading, finished, halo, lanternLife, mist, random } from './scenery';
import { terrace } from './townKit';

export function buildVillage(occasion: Occasion, lite = false) {
  const { scenery } = occasionLook(occasion);
  const rand = random(11);
  const group = new THREE.Group();
  const updates: ((time: number) => void)[] = [];
  const town = buildLunarTown(occasion, lite);
  group.add(town.group);

  /** Halos about the rising lanterns. */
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
  const [near, mid, rim] = [scenery.ground, ...scenery.walls.slice(0, 2)].map((c) => new THREE.Color(c));
  const land = new THREE.RingGeometry(0.1, 52, 72, 40).rotateX(-Math.PI / 2);
  const spot = land.attributes.position;
  for (let i = 0; i < spot.count; i++) spot.setY(i, terrace(spot.getX(i), spot.getZ(i)));
  land.computeVertexNormals();
  tint(land, (x, _, z) => {
    const r = Math.hypot(x, z);
    return [r < 16 ? near.clone().lerp(mid, r / 16) : mid.clone().lerp(rim, Math.min(1, (r - 16) / 24)), 1];
  });
  group.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: scenery.walls[1], emissiveIntensity: 0.3, roughness: 0.95 })));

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
  scenery.mountains.forEach((color, i) => hill(51 - i * 8, 13.5 - i * 3.4, 3.8 - i * 1.2, i * 2.3 + 0.6, color));
  // a bank of mist between the second row of roofs and the third
  const bank = mist(haze, 25.5, 2.6, 0.4);
  bank.position.y = terrace(25.5, 0);
  group.add(bank);

  // paper lanterns rising: narrow at the mouth, full at the shoulder, bright from the flame below
  const count = lite ? 14 : 34;
  const shape = new THREE.LatheGeometry([[0.001, -0.42], [0.22, -0.42], [0.33, -0.15], [0.4, 0.16], [0.33, 0.37], [0.001, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const flame = new THREE.Color('#fff0c0'), paper = new THREE.Color(scenery.lanterns[0]);
  const body = tint(shape, (_, y) => [flame.clone().lerp(paper, Math.min(1, (y + 0.42) / 0.7)), 1]);
  const lanterns = new THREE.InstancedMesh(body, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), count);
  lanterns.frustumCulled = false;
  const all = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + rand() * 0.5, r: 18 + rand() * 16, from: 0.15 + rand() * 0.55, speed: 0.008 + rand() * 0.02, size: 0.85 + rand() ** 2 * 1.7, p: rand() * 6,
  }));
  const glows = halos(Array<number>(count * 3).fill(0), scenery.lanterns[1], 4.6, 0.6);
  // the halo adds light, so dimming its colour fades it
  glows.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  (glows.material as THREE.PointsMaterial).vertexColors = true;
  const fade = fading(lanterns);
  const dummy = new THREE.Object3D(), shade = new THREE.Color();
  const float = (time: number) => {
    all.forEach((l, i) => {
      const k = (l.from + time * l.speed) % 1;
      const life = lanternLife(k);
      const a = l.a + Math.sin(time * 0.15 + l.p) * 0.07 + life.drift * 0.04;
      fade.setX(i, life.alpha);
      glows.geometry.attributes.color.setXYZ(i, life.alpha, life.alpha, life.alpha);
      dummy.position.set(Math.sin(a) * l.r, 7.5 + k * 8, Math.cos(a) * l.r);
      dummy.rotation.set(Math.sin(time * 0.7 + l.p) * 0.09, time * 0.3 + l.p, Math.sin(time * 0.5 + l.p) * 0.06);
      dummy.scale.setScalar(l.size * life.scale);
      dummy.updateMatrix();
      lanterns.setMatrixAt(i, dummy.matrix);
      lanterns.setColorAt(i, shade.setScalar(0.9 + Math.sin(time * 1.6 + l.p) * 0.1));
      glows.geometry.attributes.position.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z);
    });
    lanterns.instanceMatrix.needsUpdate = true;
    lanterns.instanceColor!.needsUpdate = true;
    glows.geometry.attributes.position.needsUpdate = true;
    glows.geometry.attributes.color.needsUpdate = true;
    fade.needsUpdate = true;
  };
  float(0);
  updates.push(float);
  group.add(lanterns);
  lanterns.name = 'sky-lanterns';

  return {
    ...finished(group, updates, {
      style: 'festival',
      assets: ['village-houses', 'curved-roofs', 'paper-windows', 'balconies', 'courtyard-gates', 'pavilions', 'towers', 'blossom-trees', 'red-lanterns', 'festoon-lights', 'street-lamps', 'misty-hills', 'ground-mist', 'paper-lanterns'],
    }),
    view: town.view,
  };
}
