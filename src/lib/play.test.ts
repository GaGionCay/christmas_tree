// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createCat } from './cat';
import { createDog } from './dog';
import { MID, PHONE, WIDE, createPlay, type Scene, type Stage } from './play';

const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const layouts: [string, Stage, number, number][] = [['wide', WIDE, -1.35, 1.55], ['mid', MID, -0.95, 1], ['phone', PHONE, -0.45, 0.58]];

/** A room with both pets in it, living as the scene has them live. */
function room(stage = WIDE, dogHome = -1.35, catHome = 1.55) {
  const cat = createCat(), dog = createDog(), play = createPlay(() => 0);
  cat.home = catHome;
  dog.home = dogHome;
  dog.holdsGround = stage === PHONE;
  if (stage === PHONE) dog.range = 0.2;
  let on = true;
  const tick = (dt = 0.05) => {
    play.advance(dt, cat, dog, stage, on);
    cat.hurdle = stage === PHONE && !cat.act ? dog.angle : null;
    cat.advance(dt, dog.playing);
    dog.advance(dt, cat);
  };
  const until = (done: () => boolean, limit = 4000) => { let i = 0; while (!done() && i++ < limit) tick(); expect(done()).toBe(true); };
  return { cat, dog, play, tick, until, turnOff: () => { on = false; } };
}
const playing = (r: ReturnType<typeof room>) => r.until(() => r.play.scene !== null);

describe('the pets playing together', () => {
  it('comes round every 45 to 90 seconds', () => {
    expect(createPlay(() => 0).due).toBe(45);
    expect(createPlay(() => 1).due).toBe(90);
    const { play, until } = room();
    let seconds = 0;
    const r = room();
    while (r.play.scene === null && seconds < 200) { r.tick(); seconds += 0.05; }
    expect(seconds).toBeGreaterThanOrEqual(45);
    expect(play.scene).toBeNull();
    until(() => play.scene !== null);
  });

  for (const [name, stage, dogHome, catHome] of layouts) {
    it(`is a chase, a pounce, a swipe and a roll, never nose to nose (${name})`, () => {
      const r = room(stage, dogHome, catHome);
      playing(r);
      const scenes: Scene[] = [], dogDid = new Set<string>(), catDid = new Set<string>();
      let closest = 9, dogFurthestRight = -9, seconds = 0;
      while (r.play.scene) {
        if (r.play.scene !== scenes.at(-1)) scenes.push(r.play.scene);
        dogDid.add(r.dog.state);
        catDid.add(r.cat.state);
        // how far apart they are on the snow, each as far out from the trunk as the game has it
        // in the air it may pass right over
        if (r.play.scene !== 'home' && (r.cat.act?.lift ?? 0) < 0.5) {
          const at = (angle: number, out = 0) => [(2.7 + out) * Math.sin(angle), (2.7 + out) * Math.cos(angle)];
          const [ax, az] = at(r.cat.angle, r.cat.act?.out), [bx, bz] = at(r.dog.angle, r.dog.act?.out);
          closest = Math.min(closest, Math.hypot(ax - bx, az - bz));
        }
        dogFurthestRight = Math.max(dogFurthestRight, r.dog.angle);
        r.tick();
        seconds += 0.05;
      }
      expect(scenes).toEqual(['approach', 'chase', 'pounce', 'swipe', 'roll', 'home']);
      expect([...catDid]).toEqual(expect.arrayContaining(['pounce', 'bat']));
      expect([...dogDid]).toEqual(expect.arrayContaining(['walk', 'duck', 'roll']));
      expect(closest).toBeGreaterThan(1);
      expect(seconds).toBeLessThan(18);
      expect(r.cat.angle).toBeCloseTo(catHome, 5);
      expect(r.dog.angle).toBeCloseTo(dogHome, 5);
      expect(r.play.due).toBe(45);
    });
  }

  it('waits for both pets to have nothing on', () => {
    const r = room();
    r.cat.throwToy();
    for (let i = 0; i < 100; i++) r.play.advance(0.25, r.cat, r.dog, WIDE, true);
    for (let i = 0; i < 100; i++) r.play.advance(0.25, r.cat, r.dog, WIDE, true);
    expect(r.play.due).toBeLessThan(0);
    expect(r.play.scene).toBeNull();
    r.cat.game.stop();
    r.play.advance(0.25, r.cat, r.dog, WIDE, true);
    expect(r.play.scene).toBe('approach');
  });

  it('never starts with motion reduced or a pet away, and stops if that happens', () => {
    const still = room();
    still.turnOff();
    for (let i = 0; i < 2000; i++) still.tick(0.1);
    expect(still.play.scene).toBeNull();
    const r = room();
    playing(r);
    r.turnOff();
    r.tick();
    expect([r.play.scene, r.cat.act, r.dog.act]).toEqual([null, null, null]);
  });

  it.each(['cat', 'dog'] as const)('sends them home without a jump when the %s is tapped', (who) => {
    const r = room();
    playing(r);
    r.until(() => r.play.scene === 'chase');
    r[who].poke();
    let cat = r.cat.angle, dog = r.dog.angle;
    r.tick();
    expect(r.play.scene).toBe('home');
    while (r.play.scene) {
      expect(Math.abs(turn(r.cat.angle, cat))).toBeLessThan(0.1);
      expect(Math.abs(turn(r.dog.angle, dog))).toBeLessThan(0.1);
      cat = r.cat.angle;
      dog = r.dog.angle;
      r.tick();
    }
    expect(r.cat.angle).toBeCloseTo(1.55, 5);
  });

  it.each(['cat', 'dog'] as const)('gives way to a toy thrown for the %s: that one goes to it, the other home', (who) => {
    const r = room();
    playing(r);
    r.until(() => r.play.scene === 'swipe');
    const before = [r.cat.angle, r.dog.angle];
    expect(r[who].throwToy()).toBe(true);
    r.tick();
    expect(r[who].act).toBeNull();
    expect(r.play.scene).toBe('home');
    expect(Math.abs(turn(r.cat.angle, before[0]))).toBeLessThan(0.15);
    expect(Math.abs(turn(r.dog.angle, before[1]))).toBeLessThan(0.15);
    r.until(() => r.play.scene === null && !r[who].playing);
    expect(r.cat.angle).toBeCloseTo(1.55, 2);
    expect(r.dog.angle).toBeCloseTo(-1.35, 2);
  });
});
