// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FAVORITES, MENU } from '../data/food';
import { buildCat, catRadius, CAT_SCALE } from '../three/cat';
import { buildDog, dogRadius, DOG_SCALE } from '../three/dog';
import { BOWL_RADIUS, bowlSpot, buildBowls, eatFace } from '../three/food';
import { createCat, createCatFeeder } from './cat';
import { createDog, createDogFeeder } from './dog';
import { ASK_GAP, ASK_SECONDS, FAVORITE_PACE, FIRST_ASK, FIRST_ASK_SECONDS, PILE, REFUSE_SECONDS, SNIFF_SECONDS, type Feeder, type MealEvent } from './feeding';
import { bare, LICK_EDGE, LICKS, PATE_R, pateHeight } from './pate';

const food = { kind: 'hat' as const, ...MENU.cat[1].brands[0] };
const pate = { kind: 'pate' as const, ...MENU.cat[0].brands[0] };
/** Points all over the mound, to see what a lick takes. */
const MOUND: [number, number][] = [];
for (let x = -PATE_R; x <= PATE_R; x += 0.006) for (let z = -PATE_R; z <= PATE_R; z += 0.006) if (Math.hypot(x, z) <= PATE_R) MOUND.push([x, z]);
const TICK = 0.05;
/** A cat and its feeder, living together for so long. */
const home = (random = () => 0) => {
  const cat = createCat(), feeder = createCatFeeder(random);
  const live = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      feeder.advance(TICK, cat, { face: 1.7 });
      cat.advance(TICK);
      each?.();
    }
  };
  const until = (done: () => boolean) => { let i = 0; while (!done() && i++ < 20000) live(TICK); expect(i, String(done)).toBeLessThan(20000); };
  const feed = (what: Parameters<typeof feeder.serve>[0] = food) => feeder.serve(what);
  return { cat, feeder, live, until, feed };
};

describe('when a pet asks to be fed', () => {
  it('first asks after half a minute, for longer than later, and then only now and then', () => {
    const { feeder, live } = home();
    live(FIRST_ASK - 1);
    expect(feeder.asking).toBe(false);
    live(1.1);
    expect([feeder.asking, feeder.first]).toEqual([true, true]);
    live(FIRST_ASK_SECONDS);
    expect(feeder.asking).toBe(false);
    live(ASK_GAP[0] - FIRST_ASK_SECONDS + 0.5);
    expect([feeder.asking, feeder.first]).toEqual([true, false]);
    live(ASK_SECONDS);
    expect(feeder.asking).toBe(false);
  });

  it('gives each pet its own wait', () => {
    const quick = home(() => 0), slow = home(() => 0.999);
    for (const pet of [quick, slow]) pet.live(FIRST_ASK + FIRST_ASK_SECONDS + 1);
    for (const pet of [quick, slow]) pet.live(ASK_GAP[0] - FIRST_ASK_SECONDS);
    expect([quick.feeder.asking, slow.feeder.asking]).toEqual([true, false]);
  });

  it('begs, then goes back to its own life when nobody answers', () => {
    const { cat, feeder, live, until } = home();
    until(() => cat.state === 'beg');
    expect(feeder.asking).toBe(true);
    live(FIRST_ASK_SECONDS + 0.2);
    expect([cat.act, cat.state === 'beg']).toEqual([null, false]);
  });

  it('tells whoever is listening as the sign comes and goes', () => {
    const { feeder, live } = home();
    let told = 0;
    feeder.subscribe(() => told++);
    live(FIRST_ASK + FIRST_ASK_SECONDS + 1);
    expect(told).toBe(2);
  });
});

describe('a meal', () => {
  it('goes a piece at a time, only as each bite lands', () => {
    const { cat, feeder, live, until, feed } = home();
    expect(feed()).toBe(true);
    expect(feeder.serve(food)).toBe(false);
    until(() => cat.state === 'eat');
    expect(feeder.bowl!.left).toBe(PILE.length);
    let left = PILE.length;
    until(() => {
      live(TICK);
      const now = feeder.bowl!.left;
      if (now === left) return false;
      // one at a time, with the mouth right down
      expect(left - now).toBe(1);
      expect(cat.act!.t).toBeGreaterThan(0.95);
      left = now;
      return !now;
    });
    until(() => cat.state === 'lick');
    until(() => feeder.opacity < 0.5);
    until(() => !feeder.bowl);
  });

  it('keeps what is left when the pet is interrupted', () => {
    const { cat, feeder, live, until, feed } = home();
    feed();
    until(() => feeder.bowl!.left === PILE.length - 4);
    cat.poke();
    live(1.5);
    expect([cat.state === 'eat', feeder.bowl!.left]).toEqual([false, PILE.length - 4]);
    until(() => cat.state === 'eat');
    expect(feeder.bowl!.left).toBe(PILE.length - 4);
    until(() => !feeder.bowl);
  });

  it('is come home for from half way round the tree, without a jump', () => {
    const { cat, feeder, live, until } = home();
    until(() => cat.state === 'orbit_tree' && Math.abs(Math.atan2(Math.sin(cat.angle - cat.home), Math.cos(cat.angle - cat.home))) > 2);
    feeder.serve(food);
    let last = cat.angle;
    live(4, () => {
      expect(Math.abs(Math.atan2(Math.sin(cat.angle - last), Math.cos(cat.angle - last)))).toBeLessThan(0.1);
      last = cat.angle;
    });
    until(() => cat.state === 'eat');
    until(() => !feeder.bowl);
    expect(cat.angle).toBe(cat.home);
  });

  it('is simply eaten with the head held down when motion is reduced', () => {
    const { cat, feeder, feed } = home();
    cat.still = true;
    feed();
    for (let i = 0; i < 100; i++) {
      feeder.advance(TICK, cat, { face: 1.7, still: true });
      cat.advance(TICK);
      expect([cat.state, cat.act!.t, cat.angle]).toEqual(['eat', 1, cat.home]);
    }
    expect(feeder.bowl!.left).toBeLessThan(PILE.length);
  });

  it('ends a game with a toy', () => {
    const { cat, feeder, live, feed } = home();
    cat.throwToy();
    feed();
    live(0.1);
    expect(cat.playing).toBe(false);
  });
});

describe('the bowls', () => {
  it('lie where each mouth comes down, piece by piece', () => {
    const pets = [
      { id: 'cat' as const, model: buildCat(), brain: createCat(), feeder: createCatFeeder(), r: catRadius(1.55, 0) },
      { id: 'dog' as const, model: buildDog(true), brain: createDog(), feeder: createDogFeeder(), r: dogRadius(-1.35, 0) },
    ];
    const bowls = buildBowls();
    for (const { id, model, brain, feeder, r } of pets) {
      brain.home = id === 'cat' ? 1.55 : -1.35;
      feeder.serve(food);
      let left = PILE.length, bites = 0;
      for (let i = 0; i < 2000 && feeder.bowl; i++) {
        feeder.advance(TICK, brain as never, { face: eatFace(id, true) });
        brain.advance(TICK);
        if (id === 'cat') (model as ReturnType<typeof buildCat>).update(brain as ReturnType<typeof createCat>, i * TICK, 1, false, 0, 1);
        else (model as ReturnType<typeof buildDog>).update(brain as ReturnType<typeof createDog>, i * TICK, 1, false, 'noel', 0, 1);
        const now = feeder.bowl?.left ?? 0;
        if (now === left) continue;
        left = now;
        bites++;
        bowls.update(id, feeder, brain.home, r, 1, true);
        const dish = bowls.group.getObjectByName(`${id}-bowl`)!;
        dish.updateWorldMatrix(true, false);
        const piece = dish.localToWorld(new THREE.Vector3(PILE[now].x, PILE[now].y, PILE[now].z));
        expect(model.mouth(new THREE.Vector3()).distanceTo(piece), `${id}, piece ${now}`).toBeLessThan(0.06);
      }
      expect(bites).toBe(PILE.length);
    }
  });

  it('are eaten from without a jerk, the head gliding from piece to piece', () => {
    for (const [id, served] of [['cat', food], ['dog', food], ['cat', pate]] as const) {
      const cat = createCat(), dog = createDog();
      const brain = id === 'cat' ? cat : dog, feeder = id === 'cat' ? createCatFeeder() : createDogFeeder();
      const model = id === 'cat' ? buildCat() : buildDog(true);
      feeder.serve(served);
      let last: THREE.Vector3 | null = null, worst = 0;
      for (let i = 0, after = 0; after < 60 && i < 3000; i++) {
        feeder.advance(1 / 60, brain as never, { face: eatFace(id, true) });
        brain.advance(1 / 60);
        if (!feeder.bowl) after++;
        if (id === 'cat') (model as ReturnType<typeof buildCat>).update(cat, i / 60, 1 / 60, false, 0, 1);
        else (model as ReturnType<typeof buildDog>).update(dog, i / 60, 1 / 60, false, 'noel', 0, 1);
        const at = model.mouth(new THREE.Vector3());
        // getting down to the bowl and up from it are changes of pose like any other
        if (last && i > 90 && feeder.stage === 'eating') worst = Math.max(worst, at.distanceTo(last));
        last = at;
      }
      expect(worst, `${id}, ${served.kind}`).toBeLessThan(0.04);
    }
  });

  it('have their shaders made before the first one is wanted', () => {
    const bowls = buildBowls();
    bowls.warmUp();
    const dishes = ['cat-bowl', 'dog-bowl'].map((n) => bowls.group.getObjectByName(n)!);
    expect(dishes.map((d) => [d.visible, d.scale.x < 0.001])).toEqual([[true, true], [true, true]]);
  });

  it('stand clear of the tree, its gifts and the other pet on every width of screen', () => {
    // [home angle, size] as the scene has them for a phone, a tablet and a wide screen
    for (const [catHome, dogHome, size, wide] of [[0.58, -0.45, 0.8, false], [1, -0.95, 1, false], [1.55, -1.35, 1, true]] as const) {
      const spot = (id: 'cat' | 'dog', at: number, r: number) => bowlSpot(id, at, r, size, eatFace(id, wide), new THREE.Vector3()).setY(0);
      const catR = catRadius(catHome, 0), dogR = dogRadius(dogHome, 0);
      const cat = spot('cat', catHome, catR), dog = spot('dog', dogHome, dogR);
      // gifts stand within 1.75 of the trunk
      for (const bowl of [cat, dog]) expect(bowl.length() - BOWL_RADIUS * size).toBeGreaterThan(1.75);
      expect(cat.distanceTo(dog)).toBeGreaterThan(BOWL_RADIUS * 2 * size);
      const body = (at: number, r: number) => new THREE.Vector3(Math.sin(at) * r, 0, Math.cos(at) * r);
      expect(cat.distanceTo(body(dogHome, dogR))).toBeGreaterThan(BOWL_RADIUS * size + 0.25 * DOG_SCALE * size);
      expect(dog.distanceTo(body(catHome, catR))).toBeGreaterThan(BOWL_RADIUS * size + 0.2 * CAT_SCALE * size);
    }
  });
});

describe('pate', () => {
  it('is lowered by every lick, only round the spot, until none is left', () => {
    for (let left = LICKS.length; left > 0; left--) {
      const spot = LICKS[left - 1];
      let gone = 0;
      for (const [x, z] of MOUND) {
        const taken = pateHeight(x, z, left) - pateHeight(x, z, left - 1);
        expect(taken).toBeGreaterThanOrEqual(0);
        if (taken > 1e-9) expect(Math.hypot(x - spot.x, z - spot.z)).toBeLessThan(LICK_EDGE);
        gone += taken;
      }
      expect(gone, `lick ${left - 1}`).toBeGreaterThan(0.01);
    }
    for (const [x, z] of MOUND) expect(pateHeight(x, z, 0)).toBeCloseTo(bare(x, z), 6);
  });

  it('goes under the tip of the tongue, as the lick lands and not before', () => {
    const model = buildCat(), cat = createCat(), feeder = createCatFeeder(), bowls = buildBowls();
    cat.home = 1.55;
    feeder.serve(pate);
    let left = LICKS.length, licks = 0;
    for (let i = 0; i < 2000 && feeder.bowl; i++) {
      feeder.advance(TICK, cat, { face: eatFace('cat', true) });
      cat.advance(TICK);
      model.update(cat, i * TICK, 1, false, 0, 1);
      bowls.update('cat', feeder, cat.home, catRadius(cat.home, 0), 1, true);
      const now = feeder.bowl?.left ?? 0;
      if (now === left) continue;
      expect(left - now).toBe(1);
      left = now;
      licks++;
      const dish = bowls.group.getObjectByName('cat-bowl')!;
      dish.updateWorldMatrix(true, false);
      const tip = dish.worldToLocal(model.tongueTip(new THREE.Vector3())), spot = LICKS[now];
      expect(Math.hypot(tip.x - spot.x, tip.z - spot.z), `lick ${now}`).toBeLessThan(0.015);
      expect(Math.abs(tip.y - pateHeight(spot.x, spot.z, now + 1)), `lick ${now}`).toBeLessThan(0.012);
    }
    expect(licks).toBe(LICKS.length);
  });

  it('is what the bowl shows, with the dent left as it was when the meal is interrupted', () => {
    const { cat, feeder, live, until, feed } = home();
    const bowls = buildBowls();
    feed(pate);
    const dish = bowls.group.getObjectByName('cat-bowl')!;
    const mound = dish.getObjectByName('pate') as THREE.Mesh, kibble = dish.getObjectByName('kibble')!;
    const heights = () => {
      bowls.update('cat', feeder, cat.home, 3, 1, true);
      return Array.from(mound.geometry.attributes.position.array).filter((_, i) => i % 3 === 1);
    };
    const full = heights();
    expect([mound.visible, kibble.visible]).toEqual([true, false]);
    until(() => feeder.bowl!.left === LICKS.length - 5);
    const dented = heights();
    expect(dented.filter((y, i) => y < full[i] - 0.001).length).toBeGreaterThan(20);
    cat.poke();
    live(1.5);
    expect(feeder.bowl!.left).toBe(LICKS.length - 5);
    expect(heights()).toEqual(dented);
    until(() => !feeder.bowl);
  });
});

describe('food offered before a pet has asked', () => {
  it('is eaten, by either pet, from the moment the page opens', () => {
    for (const [brain, feeder] of [[createCat(), createCatFeeder()], [createDog(), createDogFeeder()]] as const) {
      expect(feeder.hungry).toBe(true);
      feeder.serve(food);
      for (let i = 0; i < 2000 && feeder.bowl; i++) {
        (feeder as Feeder<string>).advance(TICK, brain as never, { face: 1.7 });
        brain.advance(TICK);
        expect(feeder.refusing).toBe(false);
      }
      expect([feeder.bowl, feeder.hungry]).toEqual([null, false]);
    }
  });
});

describe('food offered to a pet that is not hungry', () => {
  it('is smelled, turned away from and taken away untouched', () => {
    const { cat, feeder, live, until } = home();
    feeder.serve(food);
    until(() => !feeder.bowl);
    until(() => !cat.act);
    const heard: MealEvent[] = [];
    feeder.listen((e) => heard.push(e));
    expect(feeder.serve(food)).toBe(true);
    until(() => cat.state === 'eat');
    expect([cat.act!.sniff, feeder.refusing]).toEqual([true, false]);
    live(SNIFF_SECONDS);
    expect([cat.state, feeder.refusing, Math.sign(cat.act!.face!)]).toEqual(['refuse', true, -1]);
    live(REFUSE_SECONDS);
    expect([feeder.stage, feeder.bowl!.left]).toEqual(['fading', PILE.length]);
    until(() => !feeder.bowl);
    expect([cat.act, feeder.refusing]).toEqual([null, false]);
    expect(heard).toEqual(['refuse']);
  });

  it('is what a pet is, straight after a meal, until it next asks', () => {
    const { feeder, live, until, feed } = home();
    feed();
    expect(feeder.hungry).toBe(true);
    until(() => !feeder.bowl);
    expect(feeder.hungry).toBe(false);
    // the next request is counted from the meal
    live(ASK_GAP[0] - 1);
    expect(feeder.asking).toBe(false);
    live(1.2);
    expect([feeder.asking, feeder.hungry]).toEqual([true, true]);
  });
});

describe('a favourite', () => {
  it('is set in one place, and is on the menu', () => {
    for (const id of ['cat', 'dog'] as const) {
      const { kind, brand } = FAVORITES[id];
      expect(MENU[id].find((g) => g.kind === kind)!.brands.map((b) => b.name)).toContain(brand);
    }
  });

  it('is eaten faster, with hearts, and no more of it than of anything else', () => {
    const took = (served: typeof pate) => {
      const { cat, feeder, live, feed } = home();
      feed(served);
      let seconds = 0, bites = 0, left = feeder.bowl!.left, love = false;
      while (feeder.bowl!.left) {
        live(TICK);
        seconds += TICK;
        love ||= !!cat.act?.love;
        bites += left - feeder.bowl!.left;
        left = feeder.bowl!.left;
      }
      return { seconds, bites, love };
    };
    const best = took(pate), other = took({ ...pate, name: 'Me-O' });
    expect([best.love, other.love]).toEqual([true, false]);
    expect([best.bites, other.bites]).toEqual([LICKS.length, LICKS.length]);
    expect(best.seconds / other.seconds).toBeLessThan(FAVORITE_PACE + 0.1);
  });
});

describe('after a meal', () => {
  it('Nhím purrs and curls up for a while, then carries on', () => {
    const { cat, feeder, live, until, feed } = home();
    const heard: MealEvent[] = [];
    feeder.listen((e) => heard.push(e));
    feed();
    until(() => cat.state === 'lick');
    until(() => !feeder.bowl);
    expect([cat.state, heard]).toEqual(['curled_sleep', ['after']]);
    live(6);
    expect(cat.state).toBe('curled_sleep');
    live(1.5);
    expect(cat.act).toBeNull();
  });

  it('stretches out instead at Tết, and gets up when tapped', () => {
    const { cat, feeder, live, until, feed } = home();
    cat.theme = 'tet';
    feed();
    until(() => !feeder.bowl);
    expect(cat.state).toBe('warm_loaf_rest');
    cat.poke();
    live(0.1);
    expect(cat.act).toBeNull();
  });

  it('the corgi wiggles', () => {
    const dog = createDog(), feeder = createDogFeeder(() => 0);
    feeder.serve({ kind: 'hat', ...MENU.dog[0].brands[0] });
    for (let i = 0; i < 2000 && feeder.bowl; i++) { feeder.advance(TICK, dog, { face: -1.7 }); dog.advance(TICK); }
    expect(dog.state).toBe('wiggle');
  });
});
