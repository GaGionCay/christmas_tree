/**
 * Petting, apart from how it is drawn. A petter looks after one pet: now and then it asks to be stroked, and
 * it answers a hand that rubs it, asked or not. Food comes first: a pet with a bowl is left to eat.
 */
import { PET_ASK } from '../data/petting';
import type { Act } from './pet';

/** What a petter needs of a pet. */
export interface Pettable<S extends string> {
  state: S;
  angle: number;
  home: number;
  act: Act<S> | null;
  playing: boolean;
  poked: number;
  excited: boolean;
  game: { stop: () => void };
}

export interface PetManners<S extends string> {
  ask: S;
  /** What it does under the hand, by how warmed to it it is, 0 to 1. */
  stroked: (warmth: number) => S;
  /** Once the hand is gone, and for how long. */
  after: S; afterSeconds: number;
  walk: S; speed: number;
  /** States it cannot be woken from, and those it will ask from. */
  asleep: readonly S[]; calm: readonly S[];
}

/** How much a rub warms: about three strokes back and forth to the full. */
export const RUB = 1 / 500;

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createPetter<S extends string>({ ask, stroked, after, afterSeconds, walk, speed, asleep, calm }: PetManners<S>, random: () => number = Math.random) {
  const between = ([a, b]: readonly [number, number]) => a + random() * (b - a);
  let due = between(PET_ASK.first), asking = 0, since = 0;
  let held = false, warmth = 0, favored = 0, leaving = 0, from: number | null = null;
  let nudge = { x: 0, y: 0 };
  /** The act this petter put on the pet, so that it never takes away anyone else's. */
  let mine: Act<S> | null = null;
  let seen = '0|0';
  const listeners = new Set<() => void>(), released = new Set<() => void>();
  const snapshot = () => `${asking > 0 ? 1 : 0}|${held ? 1 : 0}`;
  const changed = () => {
    if (seen === snapshot()) return;
    seen = snapshot();
    listeners.forEach((f) => f());
  };
  const drop = (pet: Pettable<S>) => {
    if (mine && pet.act === mine) pet.act = null;
    mine = null;
  };
  const forget = () => { held = false; leaving = 0; from = null; asking = 0; warmth = favored = 0; };

  const petter = {
    subscribe: (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn); },
    snapshot,
    /** Hears of each time the hand is taken away. */
    onRelease: (fn: () => void) => { released.add(fn); return () => void released.delete(fn); },
    get asking() { return asking > 0; },
    get stroking() { return held; },
    /** Under the hand, or still getting over it. */
    get busy() { return held || leaving > 0 || from !== null; },
    get warmth() { return warmth; },
    /** The hand has lately been on the favourite spot. */
    get blissful() { return held && favored > 0; },

    /** Whether a hand may be laid on it: awake, and not at its bowl. */
    can: (pet: Pettable<S>, eating: boolean) => !eating && !asleep.includes(pet.state),

    start(pet: Pettable<S>, eating = false) {
      if (held || !petter.can(pet, eating)) return false;
      from = pet.angle;
      held = true;
      asking = 0;
      leaving = 0;
      warmth = since = favored = 0;
      nudge = { x: 0, y: 0 };
      // a game is over: the hand is better
      pet.game.stop();
      changed();
      return true;
    },

    /** The hand moved `distance` pixels; `spot` is whether it is on the favourite place, `toward` where it is from the head. */
    rub(distance: number, spot: boolean, toward = nudge) {
      if (!held) return;
      warmth = Math.min(1, warmth + distance * RUB * (spot ? 2 : 1));
      if (spot) favored = 0.6;
      nudge = toward;
    },

    end() {
      if (!held) return;
      held = false;
      leaving = afterSeconds;
      released.forEach((f) => f());
      changed();
    },

    /**
     * `eating` is whether it has a bowl, `hungry` whether it is asking for one; `face` turns it to the viewer;
     * `still` is for reduced motion.
     */
    advance(seconds: number, pet: Pettable<S>, { eating = false, hungry = false, face, still = false }: { eating?: boolean; hungry?: boolean; face?: number; still?: boolean } = {}) {
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      if (eating) {
        forget();
        drop(pet);
        return changed();
      }
      const act = (state: S, extra?: Partial<Act<S>>) => {
        pet.act = mine = { state, angle: from ?? pet.angle, heading: 1, lift: 0, t: 0, run: false, out: 0, face, ...extra };
      };
      if (held) {
        since += dt;
        favored = Math.max(0, favored - dt);
        return act(stroked(warmth), { t: since, warmth, nudge, love: warmth > 0.3 || favored > 0, bliss: favored > 0 });
      }
      if (leaving > 0) {
        leaving = Math.max(0, leaving - dt);
        const u = 1 - leaving / afterSeconds;
        return act(after, { t: u, warmth: warmth * (1 - u), nudge, lift: still ? 0 : Math.sin(Math.PI * u) });
      }
      if (from !== null) {
        // back to wherever its own life would have it
        const was = pet.act;
        pet.act = null;
        const goal = pet.angle;
        pet.act = was;
        const left = turn(from, goal);
        if (!still && Math.abs(left) > 0.02) {
          from += Math.sign(left) * Math.min(Math.abs(left), speed * dt);
          return act(walk, { heading: Math.sign(left), run: true, face: undefined });
        }
        from = null;
        drop(pet);
      }

      const ours = !!mine && pet.act === mine;
      const idle = !hungry && !pet.playing && !pet.excited && pet.poked === 0 && (ours || (!pet.act && calm.includes(pet.state) && Math.abs(turn(pet.angle, pet.home)) < 0.05));
      due = Math.max(0, due - dt);
      if (asking > 0) {
        asking = idle ? Math.max(0, asking - dt) : 0;
        since += dt;
      } else if (!due && idle) {
        asking = PET_ASK.lasts;
        since = 0;
        due = between(PET_ASK.gap);
      }
      if (asking > 0) act(ask, { t: since, angle: ours ? mine!.angle : pet.angle });
      else drop(pet);
      changed();
    },
  };
  return petter;
}
export type Petter<S extends string = string> = ReturnType<typeof createPetter<S>>;
