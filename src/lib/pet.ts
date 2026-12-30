/** What every pet shares: the clock of its routine, and the switch that shows or hides it. */
export const EXCITED_SECONDS = 4;
export const POKE_SECONDS = 1.8;

/** What a pet is made to do while the two play together, in place of its own routine. */
export interface Act<S extends string> {
  state: S;
  angle: number;
  /** The way round it looks: 1 or -1. */
  heading: number;
  /** How far off the snow, 0 to 1. */
  lift: number;
  /** How far into this part of the game. */
  t: number;
  run: boolean;
  /** Further from the trunk than usual. */
  out: number;
  /** Turned this way, when the other pet is what it looks at. */
  face?: number;
  /** At a bowl: the spot it goes for, from the bowl's middle; `y` is how high pate stands there, to lick. */
  aim?: { x: number; z: number; y?: number };
  /** Only smelling what is in the bowl. */
  sniff?: boolean;
  /** Eating what it likes best, or being stroked: hearts float up. */
  love?: boolean;
  /** Under a hand: how warmed to it, 0 to 1, which way the hand is, and whether it is on the best spot. */
  warmth?: number;
  nudge?: { x: number; y: number };
  bliss?: boolean;
}

/** Steps through `[name, seconds]` pairs round and round, and counts down the answers to a tap or a new tree. */
export function createTimers<S extends string>(routine: readonly (readonly [S, number])[]) {
  let step = 0, elapsed = 0, excited = 0, poked = 0;
  return {
    get name(): S { return routine[step][0]; },
    get elapsed() { return elapsed; },
    get excited() { return excited; },
    get poked() { return poked; },
    /** Held, the routine waits where it is. */
    advance(seconds: number, held = false) {
      // a tab left alone comes back where it was, not minutes of routine later
      const dt = Math.min(Math.max(seconds, 0), 0.25);
      poked = Math.max(0, poked - dt);
      if (excited > 0) { excited = Math.max(0, excited - dt); return; }
      if (held) return;
      elapsed += dt;
      if (elapsed < routine[step][1]) return;
      step = (step + 1) % routine.length;
      elapsed = 0;
    },
    /** Gives up on this step of the routine and goes on to the next. */
    next() { step = (step + 1) % routine.length; elapsed = 0; },
    excite() { excited = EXCITED_SECONDS; },
    touch() { poked = POKE_SECONDS; },
  };
}

/** Whether a pet is wanted, remembered on this device. Shown unless switched off. */
export function petVisibility(key: string) {
  const listeners = new Set<() => void>();
  let shown = (() => { try { return localStorage.getItem(key) !== 'off'; } catch { return true; } })();
  return {
    subscribe: (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn); },
    get: () => shown,
    set(next: boolean) {
      shown = next;
      try { localStorage.setItem(key, next ? 'on' : 'off'); } catch { /* kept for this visit only */ }
      listeners.forEach((f) => f());
    },
  };
}
