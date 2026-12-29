/** A game with a thrown toy: what both pets do with one, step by step, apart from how it is drawn. */

/** Seconds a toy is in the air, bounces included. */
export const FLIGHT = 1.3;
/**
 * Where a toy lands, as a multiple of the pet's home angle (0 is the front). A wide screen has room at the
 * sides: it lands just past home, where the bar along the bottom cannot hide it, and the pet goes round it
 * to play facing the viewer. A phone has only the middle, between home and the front.
 */
export const SPOT = 1.12, PHONE_SPOT = 0.4;

export interface Step<N extends string = string> {
  name: N;
  /** How long it lasts; a step that goes somewhere lasts until it gets there, and at least this long. */
  seconds: number;
  /** Radians short of the toy to go to, or home. */
  to?: number | 'home';
  /** Radians a second. */
  speed?: number;
}

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** `act` names the step that is done with motion reduced too: everything else needs moving about. */
export function createGame<N extends string>(plan: readonly Step<N>[], act: N) {
  // `past` is 1 when the pet plays from the far side of the toy, -1 from the near side
  let far = false;
  let step = -1, t = 0, angle = 0, home = 0, spot = 0, dir = 1, past = -1, heading = 1, still = false;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((f) => f());
  const end = () => { step = -1; changed(); };
  const game = {
    subscribe: (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn); },
    get active() { return step >= 0; },
    get phase(): N | null { return step < 0 ? null : plan[step].name; },
    /** Seconds into this step. */
    get t() { return t; },
    /** Where the pet is, as an angle round the trunk. */
    get angle() { return angle; },
    /** Where the toy lands. */
    get spot() { return spot; },
    /** The way from home to the toy: 1 or -1. */
    get dir() { return dir; },
    /** The way it is going, or last went. */
    get heading() { return heading; },
    /** A long way still to go, too far to creep. */
    get far() { return step >= 0 && far; },
    /** The toy is there until the pet turns for home. */
    get out() { return step >= 0 && plan[step].to !== 'home'; },
    /** Says no if one is already being played with. */
    start(from: number, at: number, motionless = false, throwTo = SPOT) {
      if (step >= 0) return false;
      still = motionless;
      angle = from;
      home = at;
      spot = at * throwTo;
      dir = heading = Math.sign(spot - at) || 1;
      past = throwTo > 1 ? 1 : -1;
      step = 0;
      if (still) {
        step = plan.findIndex((s) => s.name === act);
        // it lands within reach, since the pet will not be going to it
        const short = [...plan].reverse().find((s) => typeof s.to === 'number' && s.speed)?.to as number;
        spot = from - past * dir * short;
        heading = -past * dir;
      }
      t = 0;
      changed();
      return true;
    },
    stop() { if (step >= 0) end(); },
    /** Blocked, it keeps time but goes nowhere. */
    advance(seconds: number, blocked = false) {
      if (step < 0) return;
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      t += dt;
      const s = plan[step];
      let there = true;
      far = false;
      if (s.to !== undefined && !still) {
        // never back past home to stand short of a toy that is close
        const goal = s.to === 'home' ? home : spot + past * dir * (past > 0 ? s.to : Math.min(s.to, Math.abs(spot - home)));
        const left = turn(angle, goal);
        there = Math.abs(left) < 1e-3;
        if (!there && !blocked) {
          heading = Math.sign(left);
          // from the far side of the tree it hurries until it is near
          far = s.to !== 'home' && Math.abs(left) > 1;
          const stride = Math.min(Math.abs(left), (far ? 1.7 : s.speed ?? 1) * dt);
          angle += heading * stride;
          there = stride >= Math.abs(left) - 1e-3;
        }
        // arrived, it turns to the toy
        if (there && s.to !== 'home') heading = -past * dir;
      }
      if (t < s.seconds || !there) return;
      // with motion reduced there is nothing after the act: it was never away
      if (step + 1 >= plan.length || still) return end();
      step++;
      t = 0;
      if (!game.out) changed();
    },
  };
  return game;
}

/**
 * The way of a thrown toy, `u` from 0 to 1: how much of the throw is still to come, and its height above
 * where it will lie. One high arc and two bounces.
 */
export function flight(u: number) {
  const x = Math.min(1, Math.max(0, u));
  const hop = (from: number, to: number, high: number) => { const v = (x - from) / (to - from); return high * 4 * v * (1 - v); };
  const height = x < 0.62 ? 1.5 * (1 - x / 0.62) + hop(0, 0.62, 0.8) : x < 0.86 ? hop(0.62, 0.86, 0.3) : hop(0.86, 1, 0.09);
  return { left: (1 - x) ** 1.6, height };
}
