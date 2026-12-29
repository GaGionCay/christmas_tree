// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLIGHT, PHONE_SPOT, SPOT, flight } from './fetch';
import { CAT_HOME, createCat } from './cat';
import { DOG_HOME, createDog } from './dog';
import { buildToys } from '../three/toys';

const dogOnly = () => createDog();
/** Lives a pet through its game, noting each step it takes. */
function play(pet: { advance: (s: number) => void; game: { phase: string | null; angle: number; out: boolean } }, seconds = 30) {
  const steps: string[] = [], angles: number[] = [];
  for (let i = 0; i < seconds * 20 && pet.game.phase; i++) {
    if (pet.game.phase !== steps.at(-1)) steps.push(pet.game.phase);
    angles.push(pet.game.angle);
    pet.advance(0.05);
  }
  return { steps, angles };
}

describe('the thrown toys', () => {
  it('fly in one arc and two bounces, and come to rest', () => {
    expect(flight(0)).toEqual({ left: 1, height: 1.5 });
    expect(flight(0.31).height).toBeGreaterThan(1);
    expect(flight(0.74).height).toBeCloseTo(0.3, 1);
    for (const u of [0.62, 0.86, 1]) expect(flight(u).height).toBeCloseTo(0);
    expect(flight(1).left).toBe(0);
  });

  it('send the dog running to its bone, to pick it up, gnaw it lying down and go home', () => {
    const dog = dogOnly();
    expect(dog.throwToy()).toBe(true);
    expect(dog.playing).toBe(true);
    const { steps, angles } = play(dog);
    expect(steps).toEqual(['watch', 'run', 'pickup', 'gnaw', 'home']);
    // past where the bone lies, to turn and face the viewer over it, then back
    expect(Math.min(...angles)).toBeLessThan(dog.game.spot - 0.1);
    expect(dog.angle).toBeCloseTo(DOG_HOME, 2);
    expect(dog.playing).toBe(false);
  });

  it('have the cat stalk the yarn, pounce on it and bat it about', () => {
    const cat = createCat();
    cat.throwToy();
    expect(cat.state).toBe('sit');
    const { steps, angles } = play(cat);
    expect(steps).toEqual(['watch', 'stalk', 'pounce', 'bat', 'home']);
    expect(Math.max(...angles)).toBeGreaterThan(cat.game.spot + 0.1);
    expect(cat.angle).toBeCloseTo(CAT_HOME, 2);
  });

  it('on a phone, stop between home and the toy, since there is no room beyond', () => {
    const dog = createDog();
    dog.home = -0.58;
    dog.throwTo = PHONE_SPOT;
    dog.throwToy();
    const { angles } = play(dog);
    expect(Math.max(...angles)).toBeGreaterThan(-0.47);
    expect(Math.max(...angles)).toBeLessThan(dog.game.spot);
  });

  it('allow one of each at a time, and are gone once play is over', () => {
    const cat = createCat(), dog = createDog();
    expect([cat.throwToy(), cat.throwToy(), dog.throwToy(), dog.throwToy()]).toEqual([true, false, true, false]);
    let told = 0;
    dog.game.subscribe(() => told++);
    while (dog.game.out) dog.advance(0.1, cat);
    expect(told).toBeGreaterThan(0);
    play(dog);
    play(cat);
    expect([cat.game.out, dog.game.out]).toEqual([false, false]);
    expect(dog.throwToy()).toBe(true);
    dog.game.stop();
    expect(dog.playing).toBe(false);
  });

  it('lie within reach, with no running about, when motion is reduced', () => {
    for (const pet of [createCat(), createDog()]) {
      pet.still = true;
      const home = pet.angle;
      pet.throwToy();
      expect(pet.game.phase).toBe(pet.state === 'gnaw' ? 'gnaw' : 'bat');
      expect(Math.abs(pet.game.spot - home)).toBeLessThan(0.25);
      const { steps, angles } = play(pet);
      expect(steps).toHaveLength(1);
      expect(new Set(angles)).toEqual(new Set([home]));
      expect(pet.playing).toBe(false);
    }
  });

  it('keep the cat at home through the dog’s game, and the dog waiting while a lapping cat goes by', () => {
    const cat = createCat(), dog = createDog();
    while (!(cat.state === 'sit')) cat.advance(0.1);
    for (let i = 0; i < 80; i++) cat.advance(0.1, true);
    expect(cat.angle).toBe(CAT_HOME);

    const lapping = createCat(), waiting = createDog();
    while (Math.abs(lapping.angle - (Math.PI * 2 - 1.35)) > 0.1) lapping.advance(0.1);
    waiting.throwToy();
    for (let i = 0; i < 10; i++) { waiting.advance(0.1, lapping); }
    expect(waiting.aside).toBeGreaterThan(0);
    expect(waiting.angle).toBe(DOG_HOME);
    expect(dog.playing).toBe(false);
  });

  it('never bring the two pets nose to nose, on any width of screen', () => {
    for (const [dogHome, catHome, throwTo] of [[DOG_HOME, 1.55, SPOT], [-0.95, 1, SPOT], [-0.58, 0.58, PHONE_SPOT]]) {
      const cat = createCat(), dog = createDog();
      cat.home = catHome;
      dog.home = dogHome;
      cat.throwTo = dog.throwTo = throwTo;
      cat.throwToy();
      dog.throwToy();
      let closest = 9;
      for (let i = 0; i < 600 && (cat.playing || dog.playing); i++) {
        cat.advance(0.05, dog.playing);
        dog.advance(0.05, cat);
        closest = Math.min(closest, cat.angle - dog.angle);
        expect(dog.aside).toBe(0);
      }
      expect(closest).toBeGreaterThan(0.6);
    }
  });

  it('are drawn only while in play, and the yarn leaves a thread behind', () => {
    const toys = buildToys(), cat = createCat(), dog = createDog(), viewer = new THREE.Vector3(0, 3.7, 11);
    const see = () => toys.update(dog, cat, viewer, (v) => v.set(0, 0.5, 2), 2, 1);
    const shown = (name: string) => toys.group.getObjectByName(name)!.visible;
    see();
    expect([shown('bone'), shown('yarn'), shown('thread')]).toEqual([false, false, false]);
    cat.throwToy();
    dog.throwToy();
    see();
    expect([shown('bone'), shown('yarn')]).toEqual([true, true]);
    for (let t = 0; t < FLIGHT + 5; t += 0.05) { cat.advance(0.05); dog.advance(0.05); see(); }
    const thread = toys.group.getObjectByName('thread') as THREE.Mesh;
    expect(thread.geometry.drawRange.count).toBeGreaterThan(30);
    play(cat);
    play(dog);
    see();
    expect([shown('bone'), shown('yarn'), shown('thread')]).toEqual([false, false, false]);
    expect(thread.geometry.drawRange.count).toBe(0);
  });
});
