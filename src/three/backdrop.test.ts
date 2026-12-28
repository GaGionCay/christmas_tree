// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OCCASIONS } from '../lib/occasion';
import { addEnvironment } from './build';
import { buildBackdrop } from './backdrop';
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

  it('is rooftops, mountains and paper lanterns at Tết and New Year', () => {
    for (const occasion of ['tet', 'newyear'] as const) {
      const scene = buildBackdrop(occasion);
      expect(scene.group.userData.style).toBe('festival');
      expect(scene.group.userData.assets).toEqual(expect.arrayContaining(['rooftops', 'mountains', 'red-lanterns', 'paper-lanterns']));
      expect(scene.group.userData.assets).not.toContain('polar-bear');
      scene.dispose();
    }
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
      expect(triangles(full.group)).toBeLessThan(35_000);
      expect(meshes(full.group).length).toBeLessThan(45);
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
