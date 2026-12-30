/** The corgi's behaviour, apart from how it is drawn, and how it keeps out of the cat's way. */
import { createGame, SPOT, type Step } from './fetch';
import { createFeeder } from './feeding';
import { createPetter } from './petting';
import { createTimers, petVisibility, type Act } from './pet';

export type DogState = 'sit' | 'pant' | 'walk' | 'sniff' | 'lie' | 'wiggle' | 'gnaw' | 'duck' | 'roll' | 'beg' | 'eat' | 'lick' | 'refuse' | 'belly' | 'jump';

/** Where it rests, as an angle round the trunk (0 is the front): to the left, across from the cat. */
export const DOG_HOME = -1.35;
/** The cat this near on its lap, in radians, and the dog stands aside for it. */
export const MAKE_WAY = 1.35;
/** Seconds to step out of the path, or back into it. */
const STEP_SECONDS = 1.6;

const ROUTINE = [['sit', 5], ['pant', 5], ['walk', 7], ['sniff', 5], ['sit', 3], ['lie', 14], ['wiggle', 3]] as const;

/** Watch it fly, run to it, pick it up, lie down and gnaw it, go home. */
const BONE: Step<'watch' | 'run' | 'pickup' | 'gnaw' | 'home'>[] = [
  { name: 'watch', seconds: 1.3 },
  { name: 'run', seconds: 0, to: 0.22, speed: 0.8 },
  { name: 'pickup', seconds: 0.8 },
  { name: 'gnaw', seconds: 8 },
  { name: 'home', seconds: 0, to: 'home', speed: 0.45 },
];

/** Where the cat is, as far as the dog cares. */
export interface Passer { angle: number; home: number; playing?: boolean; near?: boolean; act?: unknown }

export function createDog() {
  const clock = createTimers(ROUTINE);
  let pant = true, aside = 0, stepping = 0, ducking = false;
  const game = createGame(BONE, 'gnaw');
  const dog = {
    /** With motion reduced it neither walks nor wiggles. */
    still: false,
    /** On a phone there is nowhere to step aside to without leaving the screen: it ducks, and the cat leaps. */
    holdsGround: false,
    /** Set while it plays with the cat. */
    act: null as Act<DogState> | null,
    /** At home with nothing on, ready for a game. */
    get atEase() { return !dog.act && !game.active && aside === 0 && clock.excited === 0 && clock.poked === 0 && ['sit', 'pant', 'sniff', 'lie'].includes(clock.name); },
    get excited() { return clock.excited > 0; },
    home: DOG_HOME,
    /** How far along the path its little walk takes it, towards the front. */
    range: 0.5,
    get state(): DogState {
      if (ducking) return 'duck';
      const phase = game.phase;
      if (!phase && dog.act) return dog.act.state;
      if (phase) {
        if (stepping) return 'walk';
        if (aside > 0) return 'sit';
        if (phase === 'watch') return 'wiggle';
        return phase === 'pickup' ? 'sniff' : phase === 'gnaw' ? 'gnaw' : 'walk';
      }
      if (!dog.still && (clock.excited > 0 || clock.poked > 0)) return 'wiggle';
      if (stepping) return 'walk';
      if (aside > 0) return 'sit';
      const name = clock.name;
      return dog.still && (name === 'walk' || name === 'wiggle') ? 'sit' : name;
    },
    get angle() {
      if (game.active) return game.angle;
      if (dog.act) return dog.act.angle;
      if (clock.name !== 'walk' || dog.still) return dog.home;
      return dog.home + Math.sin((clock.elapsed / ROUTINE[2][1]) * Math.PI) * dog.range;
    },
    /** On its walk: 1 going out from home, -1 coming back. */
    get heading() { return game.active ? game.heading : dog.act ? dog.act.heading : clock.elapsed < ROUTINE[2][1] / 2 ? 1 : -1; },
    /** 0 in its place, 1 right out of the cat's way. */
    get aside() { return aside; },
    /** 1 while stepping out, -1 while coming back, else 0. */
    get stepping() { return stepping; },
    get poked() { return clock.poked; },
    /** The bone it has been thrown, while the game lasts. */
    game,
    get playing() { return game.active; },
    /** Gives up a walk it was on. */
    settle() { if (clock.name === 'walk') clock.next(); },
    /** Where its toy lands, against `home`; see `SPOT`. */
    throwTo: SPOT,
    /** Says no while there is a bone already. */
    throwToy() {
      const from = dog.angle;
      if (game.active) return false;
      // the walk it was on is over: it will not be picked up again half way
      if (clock.name === 'walk') clock.next();
      return game.start(from, dog.home, dog.still, dog.throwTo);
    },
    advance(seconds: number, cat?: Passer) {
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      // a cat playing on its own side is no bother, however near the front that is
      const lapping = !!cat && !cat.act && !dog.act && Math.abs(cat.angle - cat.home) > 1e-6 && !(cat.playing && Math.sin(cat.angle) > 0.15);
      const gap = cat ? Math.atan2(Math.sin(cat.angle - dog.angle), Math.cos(cat.angle - dog.angle)) : Math.PI;
      ducking = dog.holdsGround && !!cat?.near && !cat.act && !dog.act;
      const goal = !dog.holdsGround && lapping && Math.abs(gap) < MAKE_WAY ? 1 : 0;
      stepping = Math.sign(goal - aside);
      if (stepping) aside = Math.min(1, Math.max(0, aside + (stepping * dt) / STEP_SECONDS));
      game.advance(seconds, aside > 0 || ducking);
      clock.advance(seconds, aside > 0 || ducking || game.active || !!dog.act);
    },
    excite: () => clock.excite(),
    /** A tap: says which sound it makes, by turns. */
    poke(): 'woof' | 'pant' {
      clock.touch();
      pant = !pant;
      return pant ? 'pant' : 'woof';
    },
  };
  return dog;
}
export type DogBrain = ReturnType<typeof createDog>;

export const createDogFeeder = (random?: () => number) => createFeeder<DogState>({
  pet: 'dog', walk: 'walk', beg: 'beg', eat: 'eat', lick: 'lick', refuse: 'refuse', bite: 0.65, speed: 1,
  rest: () => 'wiggle', restSeconds: 3.5,
}, random);

export const createDogPetter = (random?: () => number) => createPetter<DogState>({
  // a wag of the rear first, then over it goes
  ask: 'belly', stroked: (warmth) => (warmth < 0.25 ? 'wiggle' : 'belly'), after: 'jump', afterSeconds: 1.2, walk: 'walk', speed: 1,
  // lying down it is only resting: it may be stroked there, though it will not ask
  asleep: [], calm: ['sit', 'pant', 'sniff'],
}, random);

export const dogVisibility = petVisibility('merryconnect.v1.dog');
