/**
 * Putting the side menu away and back without making the hand wait. The 3D view stalls for a moment when it
 * is resized, so the menu moves by `transform`, which the browser carries on with through the stall, and the
 * view is resized while nothing of it is seen to change: before it moves, or after.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { reducedMotion } from '../lib/motion';
import { PANEL_MS } from '../lib/panel';
import { SIDEBAR, canHoldCanvas, isDesktop, loadSidebarHidden, saveSidebarHidden, watchDesktop } from '../lib/sidebar';

/**
 * What the 3D view is doing. `waiting`: the menu has set off and the view has not been widened yet.
 * `gliding`: as wide as the window, and sliding to or from the middle.
 */
export type Slide = null | 'waiting' | 'gliding';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const stage = () => document.querySelector('[data-testid="stage"]');
const holder = () => document.querySelector<HTMLElement>('[data-view-holder]');
/** The view, and whatever else is centred on the stage. */
const gliders = () => [holder(), ...document.querySelectorAll<HTMLElement>('[data-glide]')].filter((e): e is HTMLElement => !!e);

export function useMenuSlide() {
  const [hidden, setHidden] = useState(loadSidebarHidden);
  const [slide, setSlide] = useState<Slide>(null);
  // where the menu is headed: the screen is behind it while it moves
  const [headed, setHeaded] = useState(hidden);
  // the CSS transition, for the places where the view is resized as it goes
  const [eased, setEased] = useState(false);
  const desktop = useSyncExternalStore(watchDesktop, isDesktop);
  const run = useRef<{ animations: Animation[]; hidden: boolean } | null>(null);

  /** Puts everything where it was going, at once. */
  const settle = () => {
    const now = run.current;
    if (!now) return;
    run.current = null;
    flushSync(() => { setHidden(now.hidden); setSlide(null); });
    now.animations.forEach((a) => a.cancel());
  };
  useEffect(() => () => { run.current?.animations.forEach((a) => a.cancel()); run.current = null; }, []);

  const move = (element: HTMLElement, from: string, to: string) =>
    element.animate([{ transform: `translateX(${from})` }, { transform: `translateX(${to})` }], { duration: PANEL_MS, easing: EASE, fill: 'forwards' });
  const whenDone = (mine: NonNullable<typeof run.current>) => {
    void Promise.all(mine.animations.map((a) => a.finished)).then(() => { if (run.current === mine) settle(); }, () => {});
  };

  const toggle = () => {
    const next = !headed;
    settle();
    saveSidebarHidden(next);
    setHeaded(next);
    const aside = document.getElementById('app-menu');
    const hold = !reducedMotion() && !!aside?.animate && isDesktop() && canHoldCanvas(stage(), !next);
    if (!hold) {
      setEased(true);
      setSlide(null);
      return setHidden(next);
    }
    const half = `${SIDEBAR / 2}px`;
    const mine = { animations: [] as Animation[], hidden: next };
    run.current = mine;
    if (!next) {
      // back again: the view is wide already, so it only slides
      flushSync(() => { setEased(false); setSlide('gliding'); });
      mine.animations = [move(aside, '-100%', '0px'), ...gliders().map((e) => move(e, '0px', half))];
      return whenDone(mine);
    }
    flushSync(() => { setEased(false); setSlide('waiting'); });
    mine.animations = [move(aside, '0px', '-100%')];
    const glide = () => {
      mine.animations.push(...gliders().map((e) => move(e, half, '0px')));
      whenDone(mine);
    };
    // two frames, for the menu to be on its way; then widen, and set off once the new size is drawn
    const frames = (n: number, then: () => void) => requestAnimationFrame(() => (run.current !== mine ? undefined : n > 1 ? frames(n - 1, then) : then()));
    frames(2, () => {
      flushSync(() => setSlide('gliding'));
      let patience = 30;
      const ready = () => {
        const box = holder(), canvas = box?.querySelector('canvas');
        if (canvas && box && canvas.clientWidth !== box.clientWidth && patience-- > 0) return void frames(1, ready);
        glide();
      };
      frames(2, ready);
    });
  };

  return { hidden, headed, slide, eased, desktop, toggle };
}
