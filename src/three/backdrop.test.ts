// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OCCASIONS, skyGradient } from '../lib/occasion';
import { particleCounts } from '../lib/motion';
import { addEnvironment } from './build';
import { buildBackdrop } from './backdrop';
import { villagePlan } from './noelVillage';
import { groundAt } from './scenery';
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
    expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['snow-hills', 'cottages', 'chimney-smoke', 'festoon-lights', 'mountains', 'candle-lanterns', 'sky-lanterns', 'polar-bear', 'kitten']));
    scene.dispose();
  });

  it('is rooftops, mountains and paper lanterns at New Year', () => {
    for (const occasion of ['newyear'] as const) {
      const scene = buildBackdrop(occasion);
      expect(scene.group.userData.style).toBe('festival');
      expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['rooftops', 'mountains', 'red-lanterns', 'paper-lanterns']));
      expect(scene.group.userData.assets).not.toContain('polar-bear');
      scene.dispose();
    }
  });

  it('is a traditional village with rising lanterns at Tết', () => {
    const scene = buildBackdrop('tet');
    expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['village-houses', 'curved-roofs', 'paper-windows', 'red-lanterns', 'misty-hills', 'paper-lanterns']));
    const lanterns = scene.group.getObjectByName('sky-lanterns') as THREE.InstancedMesh;
    const height = () => lanterns.instanceMatrix.array[13];
    const before = height();
    scene.update(2);
    expect(height()).not.toBe(before);
    scene.dispose();
  });

  it('shades the village smoothly and keeps it behind the tree and its pedestal', () => {
    const scene = buildBackdrop('tet');
    for (const mesh of meshes(scene.group)) {
      const material = mesh.material as THREE.MeshStandardMaterial;
      expect(material.flatShading ?? false).toBe(false);
      // see-through things must not hide what is drawn after them
      expect(material.depthTest).toBe(true);
      if (material.transparent) expect(material.depthWrite).toBe(false);
      mesh.geometry.computeBoundingBox();
      // whatever stands above the ground stands well outside the pedestal and the furthest zoom
      const at = mesh.geometry.attributes.position;
      if (!(mesh as THREE.InstancedMesh).isInstancedMesh) for (let i = 0; i < at.count; i++) if (at.getY(i) > 0.5) expect(Math.hypot(at.getX(i), at.getZ(i))).toBeGreaterThan(19);
    }
    scene.dispose();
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
      expect(triangles(full.group)).toBeLessThan(40_000);
      expect(meshes(full.group).length).toBeLessThan(55);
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
  const radius = (h: { x: number; z: number }) => Math.hypot(h.x, h.z);
  const huddles = [...new Set(plan.map((h) => h.cluster))].map((c) => plan.filter((h) => h.cluster === c));

  it('mixes one and two storeys, and no two neighbours are alike', () => {
    expect(new Set(plan.map((h) => h.storeys))).toEqual(new Set([1, 2]));
    expect(new Set(plan.map((h) => h.accent)).size).toBe(3);
    for (let i = 1; i < plan.length; i++) {
      const [a, b] = [plan[i - 1], plan[i]].map((h) => [h.storeys, h.accent, h.facing, h.wall, h.pitch.toFixed(2), h.width.toFixed(2)]);
      expect(a.filter((v, k) => v !== b[k]).length).toBeGreaterThanOrEqual(3);
    }
    expect(villagePlan()).toEqual(plan);
  });

  it('huddles neighbours close without running them into each other', () => {
    for (const huddle of huddles) for (let i = 1; i < huddle.length; i++) {
      const [a, b] = [huddle[i - 1], huddle[i]];
      const gap = Math.hypot(a.x - b.x, a.z - b.z);
      expect(gap).toBeGreaterThan((a.width * a.scale + b.width * b.scale) / 2);
      expect(gap).toBeLessThan(6);
    }
  });

  it('stands on the snow, beyond the furthest the camera zooms', () => {
    for (const h of plan) expect(radius(h)).toBeGreaterThan(22);
    const scene = buildBackdrop();
    const box = new THREE.Box3();
    for (const mesh of meshes(scene.group)) {
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) continue;
      const at = mesh.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) if (at.getY(i) > 0.6 && Math.hypot(at.getX(i), at.getZ(i)) < 19) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(at, i));
    }
    // nothing but the pets and candle lanterns, which are low, stands near the tree
    expect(box.isEmpty()).toBe(true);
    for (const h of plan) expect(groundAt(h.x, h.z)).toBeLessThan(1.5);
    scene.dispose();
  });

  it('has fewer houses on a weak device', () => {
    expect(villagePlan(true).length).toBeLessThan(plan.length);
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
