/**
 * Hunger and meals, apart from how they are drawn. A feeder looks after one pet: it asks for food now and
 * then, takes the pet to its bowl, and counts the bites. Food goes only when a bite lands. A pet is hungry
 * when the page opens; once it has eaten a bowl it turns food down until it next asks.
 */
import { isFavorite, type Food, type PetId } from '../data/food';
import { LICKS, pateHeight } from './pate';
import type { Act } from './pet';

export const FIRST_ASK = 30;
/** Seconds from one request to the next, the least and the most. */
export const ASK_GAP = [120, 240] as const;
/** How long a pet goes on asking; longer the first time, while nobody knows what it means. */
export const FIRST_ASK_SECONDS = 30, ASK_SECONDS = 12;
export const LICK_SECONDS = 2.4, FADE_SECONDS = 1.5;
/** Before the first bite, while the pet settles over its bowl. */
const SETTLE = 0.8;
/** Turning food down: the smell of it, then looking the other way. */
export const SNIFF_SECONDS = 1.4, REFUSE_SECONDS = 2.8;
/** How long a bite of its favourite takes, against any other. */
export const FAVORITE_PACE = 0.65;

/**
 * Where the pieces lie in a bowl, in the scene's units from its middle: `z` leads away from the pet. They are
 * eaten from the last to the first, so from the near side.
 */
export const PILE: readonly { x: number; y: number; z: number }[] = Array.from({ length: 18 }, (_, i) => {
  const layer = i < 12 ? 0 : 1;
  const r = 0.085 * Math.sqrt(((layer ? i - 12 : i) + 0.5) / (layer ? 6 : 12)) * (layer ? 0.6 : 1);
  const a = i * 2.39996;
  return { x: Math.cos(a) * r, y: 0.034 + layer * 0.022, z: Math.sin(a) * r };
}).sort((a, b) => a.y - b.y || b.z - a.z);

/** What a feeder needs of a pet. */
export interface Diner<S extends string> {
  home: number;
  angle: number;
  poked: number;
  excited: boolean;
  playing: boolean;
  act: Act<S> | null;
  /** Gives up a lap or a walk it was on. */
  settle: () => void;
  game: { stop: () => void };
}

export type MealStage = 'coming' | 'eating' | 'licking' | 'sniffing' | 'refusing' | 'fading';
/** Moments worth a sound: it asks, it turns food down, it has eaten. */
export type MealEvent = 'ask' | 'refuse' | 'after';

/** How many bites, or licks of pate, a full bowl holds. */
export const portions = (food: Food) => (food.kind === 'pate' ? LICKS.length : PILE.length);

const ease = (u: number) => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export interface Manners<S extends string> {
  pet: PetId;
  walk: S; beg: S; eat: S; lick: S; refuse: S;
  /** What it does when the meal is over, and for how long. */
  rest: (pet: Diner<S>) => S;
  restSeconds: number;
  /** Seconds to a bite, and radians a second on the way to the bowl. */
  bite: number; speed: number;
}

export function createFeeder<S extends string>({ pet: who, walk, beg, eat, lick, refuse, rest, restSeconds, bite, speed }: Manners<S>, random: () => number = Math.random) {
  const gap = () => ASK_GAP[0] + random() * (ASK_GAP[1] - ASK_GAP[0]);
  let due = FIRST_ASK, asking = 0, asked = 0;
  let bowl: { food: Food; left: number; refused: boolean; favorite: boolean } | null = null;
  let hungry = true, resting = 0;
  let stage: MealStage = 'coming', t = 0, phase = 0, landed = false, angle: number | null = null, led: Diner<S> | null = null;
  let seen = '0|0|0';
  const listeners = new Set<() => void>(), heard = new Set<(event: MealEvent) => void>();
  const tell = (event: MealEvent) => heard.forEach((f) => f(event));
  const refusing = () => !!bowl?.refused && (stage === 'refusing' || stage === 'fading');
  const snapshot = () => `${asking > 0 ? asked : 0}|${bowl ? 1 : 0}|${refusing() ? 1 : 0}`;
  const changed = () => {
    if (seen === snapshot()) return;
    seen = snapshot();
    listeners.forEach((f) => f());
  };
  const release = () => {
    if (led) led.act = null;
    led = null;
    angle = null;
  };
  const feeder = {
    subscribe: (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn); },
    snapshot,
    /** Hears of each `MealEvent` as it happens. */
    listen: (fn: (event: MealEvent) => void) => { heard.add(fn); return () => void heard.delete(fn); },
    get hungry() { return hungry; },
    /** Saying no to what is in the bowl. */
    get refusing() { return refusing(); },
    get asking() { return asking > 0; },
    /** The first request of the visit, which is made harder to miss. */
    get first() { return asked === 1; },
    get bowl() { return bowl; },
    get stage(): MealStage | null { return bowl ? stage : null; },
    /** How much of the bowl is still to be seen, 1 until it starts to fade. */
    get opacity() { return bowl && stage === 'fading' ? Math.max(0, 1 - t / FADE_SECONDS) : 1; },

    /** Says no while there is a bowl already. */
    serve(food: Food) {
      if (bowl) return false;
      bowl = { food, left: portions(food), refused: !hungry, favorite: isFavorite(who, food) };
      asking = 0;
      resting = 0;
      stage = 'coming';
      // whatever it was doing for the request, it sets off from there
      changed();
      return true;
    },

    /**
     * `face` is the way it turns to eat, the bowl before it; `still` is for reduced motion, where it is
     * simply there, head down and unmoving.
     */
    advance(seconds: number, pet: Diner<S>, { face, still = false }: { face: number; still?: boolean }) {
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      if (bowl) pet.game.stop();
      else {
        due -= dt;
        if (asking > 0) asking = Math.max(0, asking - dt);
        else if (due <= 0) {
          asked++;
          asking = asked === 1 ? FIRST_ASK_SECONDS : ASK_SECONDS;
          due = gap();
          hungry = true;
          tell('ask');
        }
        changed();
        // after a meal it rests, until something better turns up
        if (resting > 0) {
          resting = pet.playing || pet.poked > 0 || pet.excited ? 0 : resting - dt;
          if (resting > 0 && led) {
            led.act = { state: rest(led), angle: angle!, heading: 1, lift: 0, t: 0, run: false, out: 0 };
            return;
          }
          return release();
        }
        if (!asking || pet.playing) return release();
      }
      led = pet;
      if (angle === null) {
        angle = pet.angle;
        pet.settle();
      }
      const act = (state: S, extra?: Partial<Act<S>>) => { pet.act = { state, angle: angle!, heading: 1, lift: 0, t: 0, run: false, out: 0, ...extra }; };
      const left = turn(angle, pet.home);
      if (still) angle = pet.home;
      else if (Math.abs(left) > 1e-3) {
        const stride = Math.min(Math.abs(left), speed * dt);
        angle += Math.sign(left) * stride;
        phase = 0;
        return act(walk, { heading: Math.sign(left), run: true });
      }
      // a tap or a new tree is answered first: the bowl waits
      if (pet.poked > 0 || pet.excited) {
        pet.act = null;
        phase = 0;
        landed = false;
        if (stage !== 'licking' && stage !== 'fading') {
          stage = 'coming';
          t = 0;
          changed();
        }
        return;
      }
      if (!bowl) return act(beg, { face: undefined });
      const pace = bowl.favorite ? bite * FAVORITE_PACE : bite, love = bowl.favorite;
      if (stage === 'coming') {
        stage = bowl.refused ? 'sniffing' : 'eating';
        t = 0;
        // a bite begins only once it has settled
        phase = -SETTLE / pace;
        landed = false;
      }
      t += dt;
      if (stage === 'sniffing') {
        if (t < SNIFF_SECONDS) return act(eat, { face, sniff: true, t: still ? 0 : 0.3 * Math.sin(t * 11) ** 2, aim: { x: 0, z: 0 } });
        stage = 'refusing';
        t = 0;
        tell('refuse');
        changed();
      }
      // away from the bowl, round towards whoever is looking
      const away = face * -0.35;
      if (stage === 'refusing') {
        if (t < REFUSE_SECONDS) return act(refuse, { face: away });
        stage = 'fading';
        t = 0;
      }
      if (stage === 'eating') {
        phase += dt / pace;
        if (phase >= 0.5 && !landed) {
          bowl.left--;
          landed = true;
        }
        if (phase >= 1) {
          phase -= 1;
          landed = false;
          if (!bowl.left) {
            stage = 'licking';
            t = 0;
          }
        }
      }
      if (stage === 'eating') {
        const dip = still ? 1 : phase < 0 ? 0 : (1 - Math.cos(phase * Math.PI * 2)) / 2;
        // head up, it moves across from the piece it has had to the next, and is there well before the bite
        const pate = bowl.food.kind === 'pate', spots = pate ? LICKS : PILE;
        const at = Math.max(0, landed ? bowl.left : bowl.left - 1);
        const next = spots[at], had = spots[bowl.left] ?? next;
        const way = landed ? 1 : ease(phase < 0 ? 1 + (phase * pace) / SETTLE : phase / 0.35);
        const from = phase < 0 ? { x: 0, z: 0 } : had;
        const aim: NonNullable<Act<S>['aim']> = { x: from.x + (next.x - from.x) * way, z: from.z + (next.z - from.z) * way };
        if (pate) {
          // the tongue goes down to the pate as it stands there, before that lick takes it
          const high = (i: number) => pateHeight(spots[i].x, spots[i].z, i + 1);
          const before = bowl.left < spots.length ? high(bowl.left) : high(at);
          aim.y = before + (high(at) - before) * way;
        }
        return act(eat, { face, love, t: dip, aim });
      }
      if (stage === 'licking') {
        if (t < LICK_SECONDS) return act(lick, { face, love });
        stage = 'fading';
        t = 0;
      }
      if (t < FADE_SECONDS) return bowl.refused ? act(refuse, { face: away }) : act(lick, { face, love });
      const ate = !bowl.refused;
      bowl = null;
      if (ate) {
        hungry = false;
        // and the next request is counted from here
        due = gap();
        resting = restSeconds;
        act(rest(pet));
        tell('after');
      } else release();
      changed();
    },
  };
  return feeder;
}
export type Feeder<S extends string = string> = ReturnType<typeof createFeeder<S>>;
