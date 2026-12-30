// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OCCASIONS, skyGradient } from '../lib/occasion';
import { particleCounts } from '../lib/motion';
import { addEnvironment } from './build';
import { buildBackdrop } from './backdrop';
import { lunarPlan } from './lunarTown';
import { villagePlan } from './noelVillage';
import { SECTORS, terrace } from './townKit';
import { homeDistance, refitCamera } from './camera';

const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};

describe('scenery behind the tree', () => {
  it('is a snowy village with sky lanterns and two sleepers at Noel', () => {
    const scene = buildBackdrop();
    expect(scene.group.userData.style).toBe('village');
    expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['snow-hills', 'cottages', 'chimney-smoke', 'festoon-lights', 'mountains', 'candle-lanterns', 'sky-lanterns', 'polar-bear']));
    scene.dispose();
  });

  it('is a lunar village with rising lanterns at Tết and New Year', () => {
    for (const occasion of ['tet', 'newyear'] as const) {
      const scene = buildBackdrop(occasion);
      expect(scene.group.userData.style).toBe('festival');
      expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['village-houses', 'curved-roofs', 'paper-windows', 'balconies', 'courtyard-gates', 'towers', 'blossom-trees', 'red-lanterns', 'misty-hills', 'paper-lanterns']));
      expect(scene.group.userData.assets).not.toContain('polar-bear');
      const lanterns = scene.group.getObjectByName('sky-lanterns') as THREE.InstancedMesh;
      const before = lanterns.instanceMatrix.array[13];
      scene.update(2);
      expect(lanterns.instanceMatrix.array[13]).not.toBe(before);
      scene.dispose();
    }
  });

  it('keeps the courtyard clear, and sees through nothing wrongly', () => {
    for (const occasion of ['tet', 'newyear'] as const) {
      const scene = buildBackdrop(occasion);
      for (const mesh of meshes(scene.group)) {
        const material = mesh.material as THREE.MeshStandardMaterial;
        expect(material.depthTest).toBe(true);
        if (material.transparent) expect(material.depthWrite).toBe(false);
        const at = mesh.geometry.attributes.position;
        // one assertion per mesh: one for every vertex of a town takes seconds
        let nearest = Infinity;
        if (!(mesh as THREE.InstancedMesh).isInstancedMesh) for (let i = 0; i < at.count; i++) if (at.getY(i) > 0.5) nearest = Math.min(nearest, Math.hypot(at.getX(i), at.getZ(i)));
        expect(nearest).toBeGreaterThan(14);
      }
      scene.view!(new THREE.Vector3(0, 5, 19));
      const slices: THREE.Object3D[] = [];
      scene.group.traverse((o) => { if (o.name === 'village-slice') slices.push(o); });
      expect(slices.filter((s) => !s.visible).length).toBeGreaterThan(0);
      scene.dispose();
    }
  });

  it('packs the lunar town wall to wall, with no two neighbours alike', () => {
    for (const lite of [false, true]) {
      const plan = lunarPlan(lite);
      for (const row of new Set(plan.map((h) => h.row))) {
        const line = plan.filter((h) => h.row === row);
        line.forEach((a, i) => {
          const b = line[(i + 1) % line.length];
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan((a.width * a.scale + b.width * b.scale) / 2 + 0.15);
          if (i + 1 < line.length) expect([a.kind, a.storeys, a.turned, a.width]).not.toEqual([b.kind, b.storeys, b.turned, b.width]);
        });
        const houses = line.filter((h) => h.kind === 'house');
        expect(new Set(houses.map((h) => h.storeys)).size).toBe(2);
      }
      expect(new Set(plan.map((h) => h.kind))).toEqual(new Set(['house', 'gate', 'pavilion']));
    }
  });

  it('turns from indigo overhead to apricot at the horizon', () => {
    const { sky } = OCCASIONS.tet;
    const [top, horizon] = [sky[0], sky.at(-1)!].map((c) => new THREE.Color(c));
    expect(top.b).toBeGreaterThan(top.r);
    expect(horizon.r).toBeGreaterThan(horizon.b);
    expect(skyGradient('tet')).toContain(`${sky.at(-1)} 43%`);
  });

  it('drifts about 500 things at Tết on a computer and 250 on a phone', () => {
    const total = (coarse: boolean) => Object.values(particleCounts('tet', coarse)).reduce((a, b) => a + b);
    expect([total(false), total(true)]).toEqual([500, 250]);
  });

  it('lights and colours each occasion its own way', () => {
    const lights = (occasion?: 'tet') => {
      const scene = new THREE.Scene();
      addEnvironment(scene, occasion);
      const sky = scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
      return [sky.color.getHexString(), sky.groundColor.getHexString()];
    };
    expect(lights()).not.toEqual(lights('tet'));
    expect(new Set(Object.values(OCCASIONS).map((o) => o.sky.join())).size).toBe(3);
    expect([OCCASIONS.noel.particles, OCCASIONS.tet.particles]).toEqual(['snow', 'petals']);
  });

  it('stays light, moves, and can never be tapped', () => {
    for (const occasion of [undefined, 'tet'] as const) {
      const full = buildBackdrop(occasion), lite = buildBackdrop(occasion, true);
      const triangles = (g: THREE.Group) => meshes(g).reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
      expect(triangles(lite.group)).toBeLessThan(triangles(full.group));
      // the Noel town is far denser, but only the slices in view are drawn
      expect(triangles(full.group)).toBeLessThan(140_000);
      expect(meshes(full.group).length).toBeLessThan(70);
      const lanterns = meshes(full.group).filter((m) => (m as THREE.InstancedMesh).isInstancedMesh).at(-1) as THREE.InstancedMesh;
      const before = lanterns.instanceMatrix.array.slice();
      full.update(5);
      expect(lanterns.instanceMatrix.array).not.toEqual(before);
      const ray = new THREE.Raycaster(new THREE.Vector3(0, 3, 0), new THREE.Vector3(0, -1, 0));
      full.group.updateMatrixWorld(true);
      expect(ray.intersectObject(full.group, true)).toEqual([]);
      full.dispose();
      lite.dispose();
    }
  });
});

describe('the Noel village', () => {
  const plan = villagePlan();
  const rows = [...new Set(plan.map((h) => h.row))].map((r) => plan.filter((h) => h.row === r));
  const slices = (g: THREE.Object3D) => { const out: THREE.Object3D[] = []; g.traverse((o) => { if (o.name === 'village-slice') out.push(o); }); return out; };

  it('packs every row wall to wall, all the way round', () => {
    for (const lite of [false, true]) {
      const houses = villagePlan(lite);
      for (const row of new Set(houses.map((h) => h.row))) {
        const line = houses.filter((h) => h.row === row);
        line.forEach((a, i) => {
          const b = line[(i + 1) % line.length];
          // closer than their two half-widths, give or take the step in depth: they press into each other
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan((a.width * a.scale + b.width * b.scale) / 2 + 0.15);
        });
      }
    }
  });

  it('climbs in terraces, with each house on its own ledge', () => {
    expect(rows.length).toBe(4);
    for (const [i, row] of rows.entries()) {
      for (const h of row) expect(terrace(h.x, h.z)).toBeCloseTo(h.y, 1);
      if (i) expect(row[0].y).toBeGreaterThan(rows[i - 1][0].y);
    }
  });

  it('mixes storeys, roofs and fronts', () => {
    for (const row of rows) {
      expect(new Set(row.map((h) => h.storeys)).size).toBe(2);
      expect(new Set(row.map((h) => h.style)).size).toBe(5);
      expect(new Set(row.map((h) => h.facing)).size).toBe(2);
    }
    expect(villagePlan()).toEqual(plan);
    expect(villagePlan(true).length).toBeLessThan(plan.length);
  });

  it('keeps clear of the tree, and out of the way of a zoomed-out camera', () => {
    for (const h of plan) expect(Math.hypot(h.x, h.z)).toBeGreaterThan(16);
    const scene = buildBackdrop();
    expect(scene.group.getObjectByName('clock')).toBeTruthy();
    const shown = () => slices(scene.group).filter((s) => s.visible).length;
    scene.view!(new THREE.Vector3(0, 4, 11));
    expect(shown()).toBe(SECTORS);
    scene.view!(new THREE.Vector3(0, 5, 19));
    expect(shown()).toBeLessThan(SECTORS);
    for (const s of slices(scene.group)) if (!s.visible) expect(Math.cos(s.userData.angle)).toBeGreaterThan(0.5);
    scene.dispose();
  });
});

describe('camera when the stage changes shape', () => {
  const target = new THREE.Vector3(0, 2.65, 0);

  it('stands further back for a narrow stage', () => {
    expect(homeDistance(1200, 700)).toBe(11.2);
    expect(homeDistance(300, 700)).toBeGreaterThan(11.2);
    expect(homeDistance(100, 900)).toBe(19);
  });

  it('keeps the visitor’s angle, and updates the aspect cleanly', () => {
    const camera = new THREE.PerspectiveCamera(36, 2, 0.1, 100);
    refitCamera(camera, target, undefined, 12, 3.7);
    expect(camera.position.toArray()).toEqual([0, 3.7, 12]);
    camera.position.set(8, 5, 6); // orbited
    const direction = () => camera.position.clone().sub(target).normalize();
    const before = direction();
    camera.aspect = 500 / 800;
    camera.updateProjectionMatrix();
    refitCamera(camera, target, 12, 18, 3.7);
    expect(direction().distanceTo(before)).toBeLessThan(1e-9);
    expect(camera.position.distanceTo(target)).toBeCloseTo(new THREE.Vector3(8, 2.35, 6).length() * 1.5);
    expect(camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
  });
});
