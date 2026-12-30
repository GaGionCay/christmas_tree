// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FAVORITE_SPOTS, PET_ASK } from '../data/petting';
import { buildCat } from '../three/cat';
import { buildDog } from '../three/dog';
import { createCat, createCatPetter } from './cat';
import { createDog, createDogPetter } from './dog';
import type { Petter } from './petting';

const TICK = 0.05;
const home = (random = () => 0) => {
  const cat = createCat(), petter = createCatPetter(random);
  const live = (seconds: number, about?: Parameters<typeof petter.advance>[2]) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      petter.advance(TICK, cat, about);
      cat.advance(TICK);
    }
  };
  const until = (done: () => boolean) => { let i = 0; while (!done() && i++ < 20000) live(TICK); expect(i, String(done)).toBeLessThan(20000); };
  return { cat, petter, live, until };
};

describe('when a pet asks to be stroked', () => {
  it('first asks after about a minute, gives up after 15 seconds, and waits 3 to 5 minutes', () => {
    const { petter, live, until } = home();
    live(PET_ASK.first[0] - 1);
    expect(petter.asking).toBe(false);
    until(() => petter.asking);
    live(PET_ASK.lasts + 0.1);
    expect(petter.asking).toBe(false);
    live(PET_ASK.gap[0] - PET_ASK.lasts - 1);
    expect(petter.asking).toBe(false);
    until(() => petter.asking);
  });

  it('gives each its own wait', () => {
    const quick = home(() => 0), slow = home(() => 0.999);
    for (const pet of [quick, slow]) pet.until(() => pet.petter.asking || pet === slow);
    expect(slow.petter.asking).toBe(false);
  });

  it('asks only when idle: not while hungry, at its bowl, playing, asleep or on a lap', () => {
    const { cat, petter, live, until } = home();
    live(PET_ASK.first[1] + 60, { hungry: true });
    expect(petter.asking).toBe(false);
    live(60, { eating: true });
    expect([petter.asking, cat.act]).toEqual([false, null]);
    until(() => petter.asking);
    expect(['sit', 'groom_lick', 'face_wash']).not.toContain(cat.state);
    cat.throwToy();
    live(0.1);
    expect([petter.asking, cat.act]).toEqual([false, null]);
  });

  it('stops asking for a tap, and leaves another’s hold on the pet alone', () => {
    const { cat, petter, live, until } = home();
    until(() => petter.asking);
    cat.poke();
    live(0.1);
    expect([petter.asking, cat.act]).toEqual([false, null]);
    const begging = { state: 'beg' as const, angle: cat.angle, heading: 1, lift: 0, t: 0, run: false, out: 0 };
    cat.act = begging;
    live(0.1, { hungry: true });
    expect(cat.act).toBe(begging);
  });
});

describe('a hand on a pet', () => {
  it('can be laid on it awake, asked or not, but not asleep or eating', () => {
    const { cat, petter, until } = home();
    expect(petter.can(cat, false)).toBe(true);
    expect(petter.can(cat, true)).toBe(false);
    until(() => cat.state === 'curled_sleep');
    expect(petter.start(cat)).toBe(false);
  });

  it('warms it as it rubs, twice as fast on the best spot, with hearts', () => {
    const plain = home(), best = home();
    for (const { cat, petter, live } of [plain, best]) {
      petter.start(cat);
      live(0.1);
      expect([cat.state, cat.act!.love]).toEqual(['stroked', false]);
    }
    plain.petter.rub(120, false);
    best.petter.rub(120, true);
    plain.live(TICK);
    best.live(TICK);
    expect(best.petter.warmth).toBeCloseTo(plain.petter.warmth * 2);
    expect([plain.cat.act!.bliss, best.cat.act!.bliss, best.cat.act!.love]).toEqual([false, true, true]);
  });

  it('ends a game, and the pet goes back to its own life when the hand leaves', () => {
    const { cat, petter, live } = home();
    cat.throwToy();
    live(2);
    petter.start(cat);
    live(0.1);
    expect(cat.playing).toBe(false);
    let released = 0, last = cat.angle;
    petter.onRelease(() => released++);
    petter.end();
    petter.end();
    for (let i = 0; i < 100; i++) {
      live(TICK);
      // no jumping back: it walks
      expect(Math.abs(Math.atan2(Math.sin(cat.angle - last), Math.cos(cat.angle - last)))).toBeLessThan(0.11);
      last = cat.angle;
    }
    expect([released, petter.busy, cat.act]).toEqual([1, false, null]);
  });

  it('has the corgi wag, then roll over, then jump up', () => {
    const dog = createDog(), petter = createDogPetter();
    const live = () => { petter.advance(TICK, dog); dog.advance(TICK); };
    petter.start(dog);
    live();
    expect(dog.state).toBe('wiggle');
    petter.rub(200, false);
    live();
    expect(dog.state).toBe('belly');
    petter.end();
    live();
    expect([dog.state, dog.act!.lift > 0]).toEqual(['jump', true]);
    for (let i = 0; i < 40; i++) live();
    expect(dog.act).toBeNull();
  });

  it('asks on its back, and the cat with her head up', () => {
    const dog = createDog(), petter = createDogPetter(() => 0);
    for (let i = 0; i < 4000 && !petter.asking; i++) { petter.advance(TICK, dog); dog.advance(TICK); }
    expect(dog.state).toBe('belly');
    const cat = home();
    cat.until(() => cat.petter.asking);
    expect(cat.cat.state).toBe('ask');
  });
});

describe('the favourite spots', () => {
  it('lie under the chin and on the belly of the models', () => {
    for (const id of ['cat', 'dog'] as const) {
      const brain = id === 'cat' ? createCat() : createDog();
      const model = id === 'cat' ? buildCat() : buildDog(true);
      const petter = (id === 'cat' ? createCatPetter() : createDogPetter()) as Petter<string>;
      petter.start(brain as never);
      petter.rub(400, false);
      petter.advance(TICK, brain as never);
      if (id === 'cat') (model as ReturnType<typeof buildCat>).update(brain as ReturnType<typeof createCat>, 1, 1, true);
      else (model as ReturnType<typeof buildDog>).update(brain as ReturnType<typeof createDog>, 1, 1, true);
      const spot = FAVORITE_SPOTS[id];
      const at = model.touch(spot.part, spot.at, new THREE.Vector3());
      const middle = model.touch(spot.part, [0, 0, 0], new THREE.Vector3());
      expect(at.y, id).toBeGreaterThan(0);
      // the chin is below her face; rolled over, the belly has come round to the underside of his middle
      if (id === 'cat') expect(at.y).toBeLessThan(middle.y);
      else expect(at.distanceTo(middle)).toBeGreaterThan(0.2);
    }
  });
});
