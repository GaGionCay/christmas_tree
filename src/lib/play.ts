/**
 * The two pets playing together: a chase, a pounce, a gentle swipe of the paw and a roll on the snow. One
 * controller moves both, so they can never run into each other; a tap or a thrown toy sends them home.
 */
import type { CatBrain, CatState } from './cat';
import type { DogBrain, DogState } from './dog';
import type { Act } from './pet';

export interface Stage {
  /** Where the dog plays. */
  dog: number;
  /** The cat's place from the dog's, in radians: the sign says which side. */
  gap: number;
  /** The cat comes by the back of the tree rather than straight across. */
  round: boolean;
  /** How far the chase carries them. */
  sway: number;
  /** How much further from the trunk than usual they play, for room to roll. */
  out: number;
  /** Further out again for the cat, where there is width enough to stand them side by side. */
  aside?: number;
  /** There is width for the cat to come round to the viewer's side for the swipe. */
  front?: boolean;
}
/** Out to the side on a wide screen, where nothing hides them; on narrower ones the cat stays on the viewer's side. */
export const WIDE: Stage = { dog: -1.25, gap: -0.55, round: true, sway: -0.2, out: 0.25, aside: 0.15, front: true };
/** `WIDE`, with the cat no further out than a window of this width to height can show. */
export const wideStage = (shape: number): Stage => ({ ...WIDE, aside: Math.min(WIDE.aside!, Math.max(0, (shape - 1.15) * 4)) });
export const MID: Stage = { dog: -1.3, gap: 0.8, round: false, sway: 0.14, out: 0.3, aside: 0.2 };
export const PHONE: Stage = { dog: -0.47, gap: 0.68, round: false, sway: 0.14, out: -0.08 };

export type Scene = 'approach' | 'chase' | 'pounce' | 'swipe' | 'roll' | 'home';
const SCENES: [Scene, number][] = [['approach', 0], ['chase', 3.2], ['pounce', 1], ['swipe', 1.8], ['roll', 2.6], ['home', 0]];
/** Radians further apart while one runs after the other: a plume of a tail takes room. */
const TAIL = 0.26;
/** Radians a second: getting there, and going home. */
const CAT_SPEED = 1.7, DOG_SPEED = 0.55;

/**
 * Where each is for the swipe on a wide screen: the cat has leapt over to the viewer's side of the dog, which
 * has scooted back, so the cat is the nearer of the two and never hidden.
 */
const SWIPE = { dog: -2.18, cat: -1.55 };
/** How high the cat goes to clear a ducking dog, in its hops onto a ball of yarn, and how long that takes. */
const OVER = 2.6, LEAP = 1.05;
/** The turn that faces one of them to the other, leaning a little to whoever is looking. */
const facing = (from: number, fromOut: number, to: number, toOut: number) => {
  const r = 2.85;
  return 0.75 * Math.atan2((r + toOut) * Math.sin(to) - (r + fromOut) * Math.sin(from), (r + toOut) * Math.cos(to) - (r + fromOut) * Math.cos(from));
};

export function createPlay(random: () => number = Math.random) {
  const wait = () => 45 + random() * 45;
  let due = wait(), step = -1, t = 0;
  let catAt = 0, dogAt = 0, catHeading = 1, dogHeading = 1;
  let stage = WIDE, over = false;

  /** Moves towards a place at a speed, by the way asked for; says whether it is there. */
  const go = (from: number, to: number, stride: number) => {
    const left = to - from;
    return Math.abs(left) <= stride ? { at: to, there: true, way: Math.sign(left) } : { at: from + Math.sign(left) * stride, there: false, way: Math.sign(left) };
  };

  const play = {
    get scene(): Scene | null { return step < 0 ? null : SCENES[step][0]; },
    get t() { return t; },
    /** Seconds until the next game. */
    get due() { return due; },

    /** `stage` is where to play on this width of screen; `on` is false when a pet is hidden or motion is reduced. */
    advance(seconds: number, cat: CatBrain, dog: DogBrain, at: Stage, on = true) {
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      if (step < 0) {
        due -= dt;
        const idle = on && !cat.playing && !dog.playing && cat.atEase && dog.atEase;
        if (due > 0 || !idle) return;
        stage = at;
        over = false;
        step = 0;
        t = 0;
        catAt = cat.angle;
        dogAt = dog.angle;
      }
      if (!on) return play.stop(cat, dog);
      // interrupted: the pet with a toy goes to it, and the other one home
      const tapped = cat.poked > 0 || dog.poked > 0 || cat.excited || dog.excited;
      if (SCENES[step][0] !== 'home' && (tapped || cat.playing || dog.playing)) {
        // mid-leap or not yet across, there is nothing to go back over
        over = over && SCENES[step][0] !== 'pounce';
        step = SCENES.length - 1;
        t = 0;
      }
      if (cat.playing) cat.act = null;
      else if (cat.act) catAt = cat.angle;
      if (dog.playing) dog.act = null;
      t += dt;
      const [scene, length] = SCENES[step];
      // the cat's side of the dog, kept the same however many times round it has come
      const base = stage.round && stage.gap < 0 ? stage.dog + stage.gap + Math.PI * 2 : stage.dog + stage.gap;
      const side = Math.sign(stage.gap);
      let done = t >= length;
      // on a wide screen the last three parts are played with the cat on the viewer's side
      const near = !!stage.front && (scene === 'pounce' || scene === 'swipe' || scene === 'roll');
      const round = stage.round && stage.gap < 0 ? Math.PI * 2 : 0;
      let catState: CatState = 'sit', dogState: DogState = 'wiggle';
      let lift = 0, run = false;
      let catTo = base, dogTo = stage.dog, catPace = CAT_SPEED, dogPace = DOG_SPEED;

      if (scene === 'home') {
        // from the viewer's side its way home lies past the dog: over it again
        if (over) lift = OVER * Math.sqrt(Math.max(0, Math.sin(Math.min(1, t / LEAP) * Math.PI)));
        catTo = cat.home;
        dogTo = dog.home;
        catPace = stage.round ? CAT_SPEED : 0.6;
        // the cat leaves first, tail and all: longer if it has a way to go to its yarn
        dogPace = t < (cat.playing ? 2.5 : 1) ? 0 : DOG_SPEED;
        if (over && t < 0.12) catPace = 0;
      } else if (scene === 'chase') {
        // there and back, twice over
        const off = (stage.sway * (1 - Math.cos((t / length) * Math.PI * 4))) / 2;
        catTo += off + side * TAIL;
        dogTo += off;
        catPace = dogPace = 1.6;
      } else if (scene === 'pounce') {
        if (!near) catTo -= side * 0.1 * Math.sin(Math.min(1, t / length) * Math.PI);
        lift = (near ? OVER : 1) * Math.sin(Math.min(1, t / length) * Math.PI);
      }
      if (near) {
        dogTo = SWIPE.dog;
        catTo = SWIPE.cat + round;
        dogPace = 1;
      }

      const c = go(catAt, catTo, catPace * dt), d = go(dogAt, dogTo, dogPace * dt);
      catAt = c.at;
      dogAt = d.at;
      if (c.way && Math.abs(c.way) === 1) catHeading = c.way;
      if (d.way) dogHeading = d.way;
      if (scene === 'approach' || scene === 'home') {
        done = (cat.playing || c.there) && (dog.playing || d.there);
        catState = lift > 0.1 ? 'pounce' : c.there ? 'sit' : 'orbit_tree';
        dogState = d.there ? (scene === 'home' ? 'sit' : 'wiggle') : 'walk';
        run = scene === 'approach';
      } else {
        // face to face
        catHeading = near ? side : -side;
        dogHeading = near ? -side : side;
        if (scene === 'chase') {
          catState = 'orbit_tree';
          dogState = 'walk';
          run = true;
          // whichever way they are going, both look that way
          catHeading = dogHeading = (Math.sin((t / length) * Math.PI * 4) >= 0 ? 1 : -1) * Math.sign(stage.sway);
        } else if (scene === 'pounce') {
          catState = 'pounce';
          dogState = 'duck';
        } else if (scene === 'swipe') catState = 'bat';
        else dogState = 'roll';
      }

      const catOut = scene === 'home' && t > LEAP ? 0 : stage.out + (stage.aside ?? 0), dogOut = scene === 'home' ? 0 : stage.out;
      const look = (from: number, fromOut: number, to: number, toOut: number) => (near && scene !== 'pounce' ? facing(from, fromOut, to, toOut) : undefined);
      if (!cat.playing) cat.act = { state: catState, angle: catAt, heading: catHeading, lift, t, run, out: catOut, face: look(catAt, catOut, dogAt, dogOut) };
      if (!dog.playing) dog.act = { state: dogState, angle: dogAt, heading: dogHeading, lift: 0, t: t / (length || 1), run, out: dogOut, face: look(dogAt, dogOut, catAt, catOut) };

      if (!done) return;
      t = 0;
      if (scene === 'home') return play.stop(cat, dog);
      step++;
      over = stage.front && step >= 2 && SCENES[step][0] !== 'home' ? true : over;
    },

    /** Over, wherever they are. */
    stop(cat: CatBrain, dog: DogBrain) {
      cat.act = dog.act = null;
      step = -1;
      due = wait();
    },
  };
  return play;
}
export type Play = ReturnType<typeof createPlay>;
export type CatAct = Act<CatState>;
export type DogAct = Act<DogState>;
