// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DOG_HOME, createDog, type DogState } from './dog';
import { CAT_HOME, createCat } from './cat';
import { buildDog } from '../three/dog';
import { buildCat } from '../three/cat';
import { BAR, clearBar, homeDistance, homeFov } from '../three/camera';
import { dogSays } from '../services/dogVoice';
import { audioEngine } from '../services/audioEngine';

const live = (dog: ReturnType<typeof createDog>, seconds: number) => {
  const seen: DogState[] = [];
  for (let i = 0; i < seconds * 10; i++) {
    dog.advance(0.1);
    if (dog.state !== seen.at(-1)) seen.push(dog.state);
  }
  return seen;
};
const until = (dog: ReturnType<typeof createDog>, state: DogState) => { for (let i = 0; dog.state !== state && i < 2000; i++) dog.advance(0.1); expect(dog.state).toBe(state); };

afterEach(() => { vi.unstubAllGlobals(); audioEngine.set({ muted: false }); });

describe('how the corgi spends its time', () => {
  it('sits, pants, walks, sniffs, lies down and wiggles', () => {
    expect(new Set(live(createDog(), 60))).toEqual(new Set(['sit', 'pant', 'walk', 'sniff', 'lie', 'wiggle']));
  });

  it('takes a short walk from home and comes back', () => {
    const dog = createDog();
    until(dog, 'walk');
    let furthest = DOG_HOME;
    while (dog.state === 'walk') { dog.advance(0.1); furthest = Math.max(furthest, dog.angle); }
    expect(furthest - DOG_HOME).toBeCloseTo(dog.range, 1);
    expect(dog.angle).toBe(DOG_HOME);
  });

  it('neither walks nor wiggles with motion reduced', () => {
    const dog = createDog();
    dog.still = true;
    const seen = live(dog, 60);
    expect(seen).not.toContain('walk');
    expect(seen).not.toContain('wiggle');
    dog.poke();
    expect(dog.state).not.toBe('wiggle');
  });

  it('answers a tap by turns, wiggling with joy', () => {
    const dog = createDog();
    expect([dog.poke(), dog.poke(), dog.poke()]).toEqual(['woof', 'pant', 'woof']);
    expect(dog.state).toBe('wiggle');
  });

  it('stands aside for the whole time the cat is near on its lap, then comes back', () => {
    const dog = createDog(), cat = createCat();
    let stoodAside = false, closest = 9;
    // one whole round of the cat's routine: a single lap
    for (let i = 0; i < 560; i++) {
      cat.advance(0.1);
      dog.advance(0.1, cat);
      if (dog.aside === 1) stoodAside = true;
      const gap = Math.abs(Math.atan2(Math.sin(cat.angle - dog.angle), Math.cos(cat.angle - dog.angle)));
      // within reach of each other round the trunk, it has to be well out of the way
      if (gap < 0.5) closest = Math.min(closest, dog.aside);
    }
    expect(stoodAside).toBe(true);
    expect(closest).toBe(1);
    expect(dog.aside).toBe(0);
  });

  it('on a phone never leaves its place: it ducks, and the cat leaps over it', () => {
    const dog = createDog(), cat = createCat();
    dog.home = -0.45;
    dog.range = 0.2;
    dog.holdsGround = true;
    cat.home = 0.58;
    let leapt = 0, ducked = 0, closestOnTheGround = 9;
    for (let i = 0; i < 560; i++) {
      cat.advance(0.1);
      dog.advance(0.1, cat);
      cat.hurdle = dog.angle;
      expect(dog.aside).toBe(0);
      const gap = Math.abs(Math.atan2(Math.sin(cat.angle - dog.angle), Math.cos(cat.angle - dog.angle)));
      if (cat.leap === null) closestOnTheGround = Math.min(closestOnTheGround, gap);
      else {
        leapt++;
        expect(cat.state).toBe('pounce');
        if (dog.state === 'duck') ducked++;
      }
    }
    expect(leapt).toBeGreaterThan(10);
    expect(ducked).toBe(leapt);
    expect(closestOnTheGround).toBeGreaterThan(0.5);
    expect(cat.angle).toBe(cat.home);
  });

  it('stays put while the cat sits at home', () => {
    const dog = createDog();
    for (let i = 0; i < 100; i++) dog.advance(0.1, { angle: CAT_HOME, home: CAT_HOME });
    expect(dog.aside).toBe(0);
  });

  it('is built with its own eyes and tap target, cheaply enough for a phone', () => {
    const count = (thin: boolean) => {
      const model = buildDog(thin);
      let triangles = 0;
      model.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
      });
      expect(model.group.getObjectByName('dog-hit')).toBeTruthy();
      expect(model.group.getObjectByName('dog-eye')).toBeTruthy();
      return triangles;
    };
    const full = count(false);
    expect(full).toBeLessThan(50000);
    expect(count(true)).toBeLessThan(full * 0.75);
  });

  it('never shares a place a finger could tap with the cat, wide screen or phone', () => {
    const dog = buildDog(), cat = buildCat();
    for (const [dogHome, catHome, size] of [[DOG_HOME, 1.55, 1], [-0.95, 1, 1], [-0.58, 0.58, 0.8]]) {
      const hound = createDog(), puss = createCat();
      hound.home = dogHome;
      puss.home = catHome;
      dog.update(hound, 1, 0.1, true, 'noel', 2, size);
      cat.update(puss, 1, 0.1, true, 2, size);
      const sphere = (group: THREE.Group, name: string) => {
        group.updateMatrixWorld(true);
        const hit = group.getObjectByName(name) as THREE.Mesh<THREE.SphereGeometry>;
        return new THREE.Sphere(hit.getWorldPosition(new THREE.Vector3()), hit.geometry.parameters.radius * group.scale.x);
      };
      expect(sphere(dog.group, 'dog-hit').intersectsSphere(sphere(cat.group, 'cat-hit'))).toBe(false);
    }
  });

  it('keeps its paws above the bar of hints on phones, short ones included', () => {
    for (const [width, height] of [[360, 571], [375, 598], [390, 775], [412, 846]]) {
      const camera = new THREE.PerspectiveCamera(homeFov(width, height), width / height, 0.1, 100);
      camera.position.set(0, 3.7, homeDistance(width, height));
      camera.lookAt(0, 2.65, 0);
      camera.updateMatrixWorld();
      clearBar(camera, width, height, new THREE.Vector3(0, 2.65, 0), 3.7);
      const dog = buildDog(), hound = createDog();
      hound.home = -0.45;
      dog.update(hound, 1, 0.1, true, 'noel', 2, 0.8);
      dog.group.updateMatrixWorld(true);
      let lowest = 0;
      const v = new THREE.Vector3();
      dog.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || mesh.name === 'dog-hit' || !mesh.visible) return;
        for (let i = 0; i < mesh.geometry.attributes.position.count; i += 7) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).project(camera);
          lowest = Math.max(lowest, ((1 - v.y) / 2) * height);
        }
      });
      expect(lowest).toBeLessThan(height - BAR);
    }
  });

  it('leaves the framing of a wide screen alone', () => {
    const camera = new THREE.PerspectiveCamera(36, 1100 / 830, 0.1, 100);
    clearBar(camera, 1100, 830, new THREE.Vector3(0, 2.65, 0), 3.7);
    expect(camera.zoom).toBe(1);
    expect(camera.view?.enabled ?? false).toBe(false);
  });

  it('stays quiet, without failing, when muted or without audio', () => {
    expect(dogSays('woof')).toBe(false);
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('blocked'); } });
    expect(dogSays('pant')).toBe(false);
    audioEngine.set({ muted: true });
    expect(dogSays('woof')).toBe(false);
  });
});
