/**
 * Hunger and meals, apart from how they are drawn. A feeder looks after one pet: it asks for food now and
 * then, takes the pet to its bowl, and counts the bites. Food goes only when a bite lands.
 */
import type { Food } from '../data/food';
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

export type MealStage = 'coming' | 'eating' | 'licking' | 'fading';

/** How many bites, or licks of pate, a full bowl holds. */
export const portions = (food: Food) => (food.kind === 'pate' ? LICKS.length : PILE.length);

const ease = (u: number) => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createFeeder<S extends string>({ walk, beg, eat, lick, bite, speed }: { walk: S; beg: S; eat: S; lick: S; bite: number; speed: number }, random: () => number = Math.random) {
  const gap = () => ASK_GAP[0] + random() * (ASK_GAP[1] - ASK_GAP[0]);
  let due = FIRST_ASK, asking = 0, asked = 0;
  let bowl: { food: Food; left: number } | null = null;
  let stage: MealStage = 'coming', t = 0, phase = 0, landed = false, angle: number | null = null, led: Diner<S> | null = null;
  let seen = '0|0';
  const listeners = new Set<() => void>();
  const snapshot = () => `${asking > 0 ? asked : 0}|${bowl ? 1 : 0}`;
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
      bowl = { food, left: portions(food) };
      asking = 0;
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
        }
        changed();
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
        t = stage === 'coming' || stage === 'eating' ? 0 : t;
        stage = stage === 'eating' ? 'coming' : stage;
        return;
      }
      if (!bowl) return act(beg, { face: undefined });
      if (stage === 'coming') {
        stage = 'eating';
        t = 0;
        // a bite begins only once it has settled
        phase = -SETTLE / bite;
        landed = false;
      }
      t += dt;
      if (stage === 'eating') {
        phase += dt / bite;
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
        const way = landed ? 1 : ease(phase < 0 ? 1 + (phase * bite) / SETTLE : phase / 0.35);
        const from = phase < 0 ? { x: 0, z: 0 } : had;
        const aim: NonNullable<Act<S>['aim']> = { x: from.x + (next.x - from.x) * way, z: from.z + (next.z - from.z) * way };
        if (pate) {
          // the tongue goes down to the pate as it stands there, before that lick takes it
          const high = (i: number) => pateHeight(spots[i].x, spots[i].z, i + 1);
          const before = bowl.left < spots.length ? high(bowl.left) : high(at);
          aim.y = before + (high(at) - before) * way;
        }
        return act(eat, { face, t: dip, aim });
      }
      if (stage === 'licking') {
        if (t < LICK_SECONDS) return act(lick, { face });
        stage = 'fading';
        t = 0;
      }
      if (t < FADE_SECONDS) return act(lick, { face });
      bowl = null;
      release();
      changed();
    },
  };
  return feeder;
}
export type Feeder<S extends string = string> = ReturnType<typeof createFeeder<S>>;
