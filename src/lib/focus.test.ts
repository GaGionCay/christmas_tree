import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HOMEWARD, centredOn, follow, kept, petUnder, type Seen } from './focus';
import { turnAbout } from './orbit';
import { CLOSEST, HOME_VIEW, applyView, limitsAt, zoomAt, type View } from './zoom';

const LIMITS = limitsAt(11.25), W = 1100, H = 830;

function scene() {
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100), target = new THREE.Vector3(0, 2.65, 0);
  camera.position.set(0, 3.7, 12);
  /** Where a world point is drawn, in fractions of the stage, at a zoom. */
  const drawn = (view: View, at: THREE.Vector3) => {
    camera.lookAt(target);
    camera.updateMatrixWorld();
    applyView(camera, W, H, { zoom: 1, offsetY: 0 }, view);
    const p = at.clone().project(camera);
    return [(p.x + 1) / 2, (1 - p.y) / 2] as const;
  };
  return { camera, target, drawn };
}
const same = (a: readonly number[], b: readonly number[]) => {
  expect(a[0]).toBeCloseTo(b[0], 5);
  expect(a[1]).toBeCloseTo(b[1], 5);
};

describe('the pet under the pointer', () => {
  const cat: Seen = { id: 'cat', x: 500, y: 400, tall: 100, hidden: false };
  const dog: Seen = { id: 'dog', x: 640, y: 400, tall: 100, hidden: false };

  it('is meant from well around it, and from no further', () => {
    expect(petUnder(500, 335, [cat])?.id).toBe('cat');
    expect(petUnder(500, 320, [cat])).toBeUndefined();
  });

  it('keeps a finger-sized area when drawn small', () => {
    expect(petUnder(545, 400, [{ ...cat, tall: 20 }])?.id).toBe('cat');
  });

  it('is the nearer of two, and never one that is hidden', () => {
    expect(petUnder(565, 400, [cat, dog])?.id).toBe('cat');
    expect(petUnder(580, 400, [cat, dog])?.id).toBe('dog');
    expect(petUnder(500, 400, [{ ...cat, hidden: true }])).toBeUndefined();
  });
});

describe('zooming out of a turned view', () => {
  it('drags nothing back while still close', () => {
    expect(kept(4, 3)).toBe(1);
    expect(kept(2, HOMEWARD)).toBe(1);
  });

  it('comes all the way home by the framing it started with, a little at each step', () => {
    let left = 1, z = 3;
    for (const next of [2, 1.5, 1.3, 1.1]) {
      const step = kept(z, next);
      expect(step).toBeGreaterThan(0);
      left *= step;
      z = next;
    }
    expect(left).toBeCloseTo(0.1 / (HOMEWARD - 1), 5);
    expect(kept(z, 1)).toBe(0);
    expect(kept(1, 0.8)).toBe(1);
  });
});

describe('what was zoomed in on stays put', () => {
  const pet = new THREE.Vector3(1.9, 0.5, 2.1);

  it('under the pointer at every zoom, as close as it goes', () => {
    const { drawn } = scene(), at = drawn(HOME_VIEW, pet);
    let view = HOME_VIEW;
    for (const z of [1.5, 3, CLOSEST, 2]) {
      view = zoomAt(view, z, at[0], at[1], LIMITS);
      same(drawn(view, pet), at);
    }
  });

  it('while the view turns about it', () => {
    const { camera, target, drawn } = scene();
    const view = zoomAt(HOME_VIEW, 4, ...(drawn(HOME_VIEW, pet) as [number, number]), LIMITS);
    const was = drawn(view, pet);
    for (let i = 0; i < 6; i++) {
      turnAbout(camera.position, target, pet, 1.1, 0.02);
      same(drawn(view, pet), was);
    }
  });

  it('while it walks right round the tree, which never comes between', () => {
    const { camera, target, drawn } = scene();
    const view = zoomAt(HOME_VIEW, 4, ...(drawn(HOME_VIEW, pet) as [number, number]), LIMITS);
    const was = drawn(view, pet), from = pet.clone();
    const distance = camera.position.distanceTo(pet);
    for (let angle = 0.3; angle < 7; angle += 0.3) {
      const to = new THREE.Vector3(Math.sin(angle) * 2.8, 0.5, Math.cos(angle) * 2.8);
      follow(camera.position, target, from, to);
      from.copy(to);
      same(drawn(view, to), was);
      expect(camera.position.distanceTo(to)).toBeCloseTo(distance, 5);
      expect(Math.hypot(camera.position.x, camera.position.z)).toBeGreaterThan(Math.hypot(to.x, to.z) + 4);
      expect(camera.position.y).toBeGreaterThan(0);
    }
  });

  it('and comes to the middle when focused', () => {
    const { drawn } = scene(), high = new THREE.Vector3(1.9, 1.5, 2.1), at = drawn(HOME_VIEW, high);
    same(drawn(centredOn(HOME_VIEW, 3, at[0], at[1]), high), [0.5, 0.5]);
    // from a view already zoomed in, too
    const close = zoomAt(HOME_VIEW, 2, 0.6, 0.8, LIMITS), now = drawn(close, high);
    same(drawn(centredOn(close, 3, now[0], now[1]), high), [0.5, 0.5]);
  });

  it('or as near the middle as the picture goes, for one at its very foot', () => {
    const { drawn } = scene(), at = drawn(HOME_VIEW, pet);
    const [x, y] = drawn(centredOn(HOME_VIEW, 3, at[0], at[1]), pet);
    expect(x).toBeCloseTo(0.5, 5);
    expect(y).toBeGreaterThanOrEqual(0.5);
    expect(y).toBeLessThan(0.7);
  });
});
