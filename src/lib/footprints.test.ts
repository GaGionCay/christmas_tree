// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStepper, type Gait, type Print } from './footprints';
import { createCat } from './cat';
import { createDog } from './dog';
import { buildCat } from '../three/cat';
import { buildDog } from '../three/dog';
import { MOST_PRINTS, PRINT_LIFE, buildFootprints } from '../three/footprints';
import { snowHeight } from '../three/petKit';

const FRAME = 1 / 60;

function pets() {
  const cat = createCat(), dog = createDog();
  const models = { cat: buildCat(), dog: buildDog(true) };
  let time = 0;
  const frame = () => {
    time += FRAME;
    cat.advance(FRAME);
    dog.advance(FRAME, cat);
    models.cat.update(cat, time, FRAME, false);
    models.dog.update(dog, time, FRAME, false);
  };
  frame();
  return { cat, dog, models, frame };
}

/** Frames of one pet: what it did, and the prints it left while it did. */
function watch(kind: 'cat' | 'dog', want: (state: string) => boolean, frames = 240) {
  const all = pets(), brain = all[kind], model = all.models[kind], stepper = createStepper();
  for (let i = 0; !want(brain.state) && i < 9000; i++) all.frame();
  expect(want(brain.state)).toBe(true);
  // let the last pose settle
  for (let i = 0; i < 30; i++) all.frame();
  const seen: { print: Print; gait: Gait; before: Gait }[] = [];
  let before = model.gait();
  for (let i = 0; i < frames && want(brain.state); i++) {
    all.frame();
    const gait = model.gait();
    for (const print of stepper.step(gait)) seen.push({ print, gait, before });
    before = gait;
  }
  return seen;
}

describe('where the prints are made', () => {
  for (const [kind, walk] of [['cat', 'orbit_tree'], ['dog', 'walk']] as const) {
    it(`the ${kind} walking leaves them under its paws, facing its way, left and right by turns`, () => {
      const seen = watch(kind, (s) => s === walk);
      expect(seen.length).toBeGreaterThan(8);
      for (const { print, gait, before } of seen) {
        // where the paw was as it reached furthest forward, a frame before it was seen to start back
        expect({ x: print.x, z: print.z }).toEqual(before.feet[print.paw]);
        expect(print.facing).toBe(gait.facing);
      }
      // each pair of paws in turn: never the same side twice running
      for (const pair of [[0, 1], [2, 3]]) {
        const order = seen.filter((s) => pair.includes(s.print.paw)).map((s) => s.print.paw);
        expect(order.length).toBeGreaterThan(3);
        expect(order.every((paw, i) => !i || paw !== order[i - 1])).toBe(true);
      }
    });
  }

  it('none while a pet sits, lies or sleeps', () => {
    for (const state of ['sit', 'curled_sleep', 'groom_lick']) expect(watch('cat', (s) => s === state)).toEqual([]);
    for (const state of ['sit', 'lie', 'wiggle']) expect(watch('dog', (s) => s === state)).toEqual([]);
  });

  const stood = (lift: number, at = 0): Gait => ({ x: at, z: 0, facing: 0, lift, standing: true, feet: [-1, 1, -1, 1].map((s, i) => ({ x: at + s * 0.1, z: i < 2 ? 0.2 : -0.2 })) });

  it('none in the air, and all four where it comes down', () => {
    const stepper = createStepper();
    expect(stepper.step(stood(0))).toEqual([]);
    for (let i = 1; i < 20; i++) expect(stepper.step(stood(0.5, i * 0.05))).toEqual([]);
    const landed = stepper.step(stood(0, 1));
    expect(landed.map((p) => p.paw)).toEqual([0, 1, 2, 3]);
    expect(landed[0].x).toBeCloseTo(0.9);
    expect(stepper.step(stood(0, 1))).toEqual([]);
  });

  it('none for a pet put somewhere else in one go, or brought back from hiding', () => {
    const stepper = createStepper();
    stepper.step(stood(0));
    expect(stepper.step(stood(0, 3))).toEqual([]);
    stepper.reset();
    expect(stepper.step(stood(0, 3.1))).toEqual([]);
  });
});

describe('the prints in the snow', () => {
  /** A walker going straight on, a paw at a time. */
  const walker = () => {
    let t = 0;
    return {
      gait: (): Gait => {
        t += FRAME;
        const x = 2.8;
        return { x, z: t, facing: 0, lift: 0, standing: true, feet: [0, 1, 2, 3].map((i) => ({ x: x + (i % 2 ? 0.1 : -0.1), z: t + (i < 2 ? 0.3 : -0.3) + Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.15 })) };
      },
    };
  };
  const run = (prints: ReturnType<typeof buildFootprints>, seconds: number, pet: ReturnType<typeof walker> | undefined, on = true) => {
    for (let i = 0; i < seconds * 60; i++) prints.update(FRAME, on, [pet, undefined]);
  };

  it('lie on the snow and are snowed over in twelve to fifteen seconds, the oldest first', () => {
    expect(PRINT_LIFE).toBeGreaterThanOrEqual(12);
    expect(PRINT_LIFE).toBeLessThanOrEqual(15);
    const prints = buildFootprints();
    run(prints, 3, walker());
    const made = prints.showing;
    expect(made).toBeGreaterThan(10);
    const at = new THREE.Matrix4(), spot = new THREE.Vector3();
    prints.mesh.getMatrixAt(0, at);
    spot.setFromMatrixPosition(at);
    expect(spot.y).toBeCloseTo(snowHeight(Math.hypot(spot.x, spot.z)) + 0.006);
    run(prints, PRINT_LIFE - 2, undefined);
    expect(prints.showing).toBeGreaterThan(0);
    expect(prints.showing).toBeLessThan(made);
    run(prints, 3, undefined);
    expect(prints.showing).toBe(0);
  });

  it('are never more than the cap, the same patch used again', () => {
    const prints = buildFootprints(), pet = walker();
    const { geometry, material } = prints.mesh;
    for (let i = 0; i < 60 * 120; i++) prints.update(FRAME, true, [pet, pet]);
    expect(prints.mesh.count).toBeLessThanOrEqual(MOST_PRINTS);
    expect(prints.mesh.instanceMatrix.count).toBe(MOST_PRINTS);
    expect(prints.mesh.geometry).toBe(geometry);
    expect(prints.mesh.material).toBe(material);
  });

  it('are cleared away off the snow, and none are made there', () => {
    const prints = buildFootprints(), pet = walker();
    run(prints, 3, pet);
    run(prints, 1, pet, false);
    expect(prints.mesh.count).toBe(0);
    expect(prints.showing).toBe(0);
  });

  it('are never what a tap lands on', () => {
    const prints = buildFootprints();
    run(prints, 3, walker());
    prints.mesh.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(2.8, 5, 1), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObject(prints.mesh)).toEqual([]);
  });
});
