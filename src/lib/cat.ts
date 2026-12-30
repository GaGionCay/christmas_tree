/** The cat's behaviour, apart from how it is drawn: the 3D scene and the flat view share it. */
import type { MusicTheme } from '../services/audioEngine';
import { createGame, SPOT, type Step } from './fetch';
import { createFeeder } from './feeding';
import { createPetter } from './petting';
import { createTimers, petVisibility, type Act } from './pet';

export { POKE_SECONDS, EXCITED_SECONDS } from './pet';

export type CatState = 'sit' | 'orbit_tree' | 'groom_lick' | 'face_wash' | 'curled_sleep' | 'warm_loaf_rest' | 'excited_look_up' | 'stalk' | 'pounce' | 'bat' | 'beg' | 'eat' | 'lick' | 'refuse' | 'ask' | 'stroked';

/** Where it sits, as an angle round the trunk (0 is the front): to the right, clear of the boxes. */
export const CAT_HOME = 1.7;
const ORBIT_SECONDS = 20;
/** What the cat is called. */
export const CAT_NAME = 'Nhím';

/**
 * Where the dog will not move, the cat goes over it. Within `JUMP` radians of it, as the lap counts them, it
 * is in the air and covers `SPAN` either side; out to `WINDOW` it hurries or dawdles to make the two meet up.
 */
const WINDOW = 0.85, SPAN = 0.52, JUMP = 0.2;

/** `rest` is asleep or lounging, as the season has it. */
const ROUTINE = [['sit', 5], ['orbit_tree', ORBIT_SECONDS], ['groom_lick', 6], ['sit', 3], ['face_wash', 6], ['rest', 16]] as const;

/** Nobody curls up against the cold at Tết. */
export const restPose = (theme: MusicTheme): CatState => (theme === 'tet' ? 'warm_loaf_rest' : 'curled_sleep');

/** Watch it fly, creep up on it, pounce, bat it about, go home. */
const YARN: Step<'watch' | 'stalk' | 'pounce' | 'bat' | 'home'>[] = [
  { name: 'watch', seconds: 1.3 },
  { name: 'stalk', seconds: 1.6, to: 0.42, speed: 0.3 },
  { name: 'pounce', seconds: 0.6, to: 0.2, speed: 1 },
  { name: 'bat', seconds: 7 },
  { name: 'home', seconds: 0, to: 'home', speed: 0.6 },
];

export function createCat() {
  const clock = createTimers(ROUTINE);
  const game = createGame(YARN, 'bat');
  let purr = false;
  /** Where its lap or its game has it, before any leap. */
  const along = () => (game.active ? game.angle : cat.act ? cat.act.angle : clock.name === 'orbit_tree' && !cat.still ? cat.home + (clock.elapsed / ORBIT_SECONDS) * Math.PI * 2 : cat.home);
  const past = () => (cat.hurdle === null ? Math.PI : Math.atan2(Math.sin(along() - cat.hurdle), Math.cos(along() - cat.hurdle)));
  const cat = {
    theme: 'noel' as MusicTheme,
    /** With motion reduced it never sets off round the tree. */
    still: false,
    /** Where it rests, as `CAT_HOME`; a narrow screen brings it round to the front. */
    home: CAT_HOME,
    /** The angle of a dog that is staying put, to be leapt over; else nothing is in the way. */
    hurdle: null as number | null,
    /** Set while it plays with the dog. */
    act: null as Act<CatState> | null,
    /** At home with nothing on, ready for a game. */
    get atEase() { return !cat.act && !game.active && clock.excited === 0 && clock.poked === 0 && Math.abs(cat.angle - cat.home) < 1e-6; },
    get excited() { return clock.excited > 0; },
    /** In the air over it, -1 taking off to 1 landing, or null. */
    get leap() { const d = past(); return Math.abs(d) < JUMP ? d / JUMP : null; },
    /** Beside that dog, where a tail trailing low would sweep into it. */
    get crowded() { return cat.hurdle !== null && Math.abs(Math.atan2(Math.sin(cat.angle - cat.hurdle), Math.cos(cat.angle - cat.hurdle))) < 0.98; },
    /** Close enough that the dog had better keep its head down. */
    get near() { return Math.abs(past()) < 0.5; },
    get state(): CatState {
      if (cat.leap !== null) return 'pounce';
      const phase = game.phase;
      if (!phase && cat.act) return cat.act.state;
      if (phase) return phase === 'watch' ? 'sit' : phase === 'home' || game.far ? 'orbit_tree' : phase;
      if (clock.excited > 0) return 'excited_look_up';
      const name = clock.name;
      return name === 'rest' ? restPose(cat.theme) : name === 'orbit_tree' && cat.still ? 'sit' : name;
    },
    /** Its angle round the trunk. Stopped on the way, it waits where it got to. */
    get angle() {
      const d = past(), a = Math.abs(d);
      if (a >= WINDOW) return along();
      const out = a <= JUMP ? (a * SPAN) / JUMP : SPAN + ((a - JUMP) * (WINDOW - SPAN)) / (WINDOW - JUMP);
      return along() + Math.sign(d) * (out - a);
    },
    /** Seconds left of the answer to a tap. */
    get poked() { return clock.poked; },
    /** The way round it is going: a lap goes one way, a game either. */
    get heading() { return game.active ? game.heading : cat.act ? cat.act.heading : 1; },
    /** The yarn it has been thrown, while the game lasts. */
    game,
    get playing() { return game.active; },
    /** Gives up a lap it was on. */
    settle() { if (clock.name === 'orbit_tree') clock.next(); },
    /** Where its toy lands, against `home`; see `SPOT`. */
    throwTo: SPOT,
    /** Says no while there is yarn already. */
    throwToy() {
      const from = along();
      if (game.active) return false;
      // a lap it was on is given up, rather than picked up again half way round
      if (clock.name === 'orbit_tree') clock.next();
      return game.start(from, cat.home, cat.still, cat.throwTo);
    },
    /** `dogBusy` keeps it from setting off round the tree through the dog's game. */
    advance(seconds: number, dogBusy = false) {
      game.advance(seconds);
      clock.advance(seconds, game.active || !!cat.act || (dogBusy && clock.name === 'sit' && clock.elapsed > 4));
    },
    /** A new tree to look at. */
    excite: () => clock.excite(),
    /** A tap: says which sound it makes. Dozing, it only purrs; awake, it takes turns. */
    poke(): 'meow' | 'purr' {
      const asleep = cat.state === 'curled_sleep' || cat.state === 'warm_loaf_rest';
      clock.touch();
      purr = !purr;
      return asleep || !purr ? 'purr' : 'meow';
    },
  };
  return cat;
}
export type CatBrain = ReturnType<typeof createCat>;

export const createCatFeeder = (random?: () => number) => createFeeder<CatState>({
  pet: 'cat', walk: 'orbit_tree', beg: 'beg', eat: 'eat', lick: 'lick', refuse: 'refuse', bite: 0.9, speed: 1.7,
  // full, it curls up, or stretches out where nobody curls up against the cold
  rest: (pet) => restPose((pet as { theme?: MusicTheme }).theme ?? 'noel'), restSeconds: 7,
}, random);

export const createCatPetter = (random?: () => number) => createPetter<CatState>({
  ask: 'ask', stroked: () => 'stroked', after: 'stroked', afterSeconds: 0.9, walk: 'orbit_tree', speed: 1.7,
  asleep: ['curled_sleep', 'warm_loaf_rest'], calm: ['sit', 'groom_lick', 'face_wash'],
}, random);

export const catVisibility = petVisibility('merryconnect.v1.cat');
