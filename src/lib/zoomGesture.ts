/**
 * Every gesture on the 3D view: a drag or one finger turns it; the wheel, a trackpad pinch or two fingers
 * zoom; two fingers, the right button or Space with a drag move the picture; and the double tap. It also
 * holds back single taps for as long as a second one could still follow, so a double tap is never a tap.
 */
import { TAP_SLOP, watchTaps } from './tap';

/** The longest gap between the two taps of a double tap, in ms, and how far apart they may land. */
export const DOUBLE_MS = 280;
const DOUBLE_SLOP = 30;

export interface ZoomHandlers {
  /** Zoom by `factor`, keeping what is at (x, y) there. Pixels of the element, as everywhere here. */
  zoom: (factor: number, x: number, y: number) => void;
  pan: (dx: number, dy: number) => void;
  double: (x: number, y: number) => void;
  rotate: (dx: number, dy: number) => void;
  /** A finger or button has just gone down on the view, or a second finger has joined. */
  grab: () => void;
  /** Something else has the pointer: a card being dragged. */
  busy: () => boolean;
}

export function watchZoom(el: HTMLElement, on: ZoomHandlers) {
  const down = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  /** What one pointer does: decided as it lands. */
  let drag: 'rotate' | 'pan' | null = null;
  let pinched = false, rightDrag = false;
  /** The finger left over from a pinch turns nothing until it plainly means to. */
  let settling = false;
  let space = false, over = false;
  /** This gesture was not a tap, or was the second of a double one. */
  let moved = false;
  let last: { x: number; y: number; at: number } | null = null;
  let held: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A second press that may make a double tap, while the first tap waits. */
  let second = false;

  const at = (e: { clientX: number; clientY: number }) => {
    const box = el.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const flush = () => {
    clearTimeout(timer);
    const run = held;
    held = null;
    run?.();
  };
  const wait = (ms: number) => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const pair = () => {
    const [a, b] = [...down.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const press = (e: PointerEvent) => {
    if (on.busy()) return;
    const p = at(e);
    if (!down.size) {
      start = p;
      pinched = moved = settling = rightDrag = false;
      drag = e.button === 2 || (e.button === 0 && space) ? 'pan' : e.button === 0 ? 'rotate' : null;
      second = !!last && e.timeStamp - last.at < DOUBLE_MS && Math.hypot(p.x - last.x, p.y - last.y) < DOUBLE_SLOP;
      if (second) clearTimeout(timer);
      else flush();
    }
    down.set(e.pointerId, p);
    if (down.size === 2) pinched = moved = true;
    on.grab();
  };
  const move = (e: PointerEvent) => {
    const was = down.get(e.pointerId);
    if (!was || on.busy()) return;
    const p = at(e);
    if (down.size >= 2) {
      const before = pair();
      down.set(e.pointerId, p);
      const now = pair();
      if (before.apart > 0 && now.apart > 0) on.zoom(now.apart / before.apart, before.x, before.y);
      on.pan(now.x - before.x, now.y - before.y);
      return;
    }
    down.set(e.pointerId, p);
    const far = Math.hypot(p.x - start.x, p.y - start.y) >= TAP_SLOP;
    if (settling) {
      settling = !far;
      return;
    }
    const first = !moved && far;
    if (first) {
      moved = true;
      rightDrag = e.buttons === 2;
    }
    // turning follows the very first pixel; the picture waits to be sure this is no tap
    if (drag === 'rotate') on.rotate(p.x - was.x, p.y - was.y);
    else if (drag === 'pan' && first) on.pan(p.x - start.x, p.y - start.y);
    else if (drag === 'pan' && moved) on.pan(p.x - was.x, p.y - was.y);
  };
  const release = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return;
    if (down.size) {
      // from where the other finger is now, so nothing jumps
      if (down.size === 1) {
        start = [...down.values()][0];
        drag = 'rotate';
        settling = true;
      }
      return;
    }
    // the button that moved the picture should not then bring up a menu, wherever it was let go
    if (rightDrag) {
      window.addEventListener('contextmenu', noMenu, true);
      setTimeout(() => window.removeEventListener('contextmenu', noMenu, true), 100);
    }
    // the second press came to nothing, so the first tap stands
    if (second && (moved || e.type !== 'pointerup')) flush();
  };

  const tapped = (e: PointerEvent) => {
    const p = at(e);
    if (second) {
      second = false;
      last = null;
      held = null;
      moved = true;
      on.double(p.x, p.y);
    } else last = { ...p, at: e.timeStamp };
  };

  const wheel = (e: WheelEvent) => {
    // the page neither scrolls nor, for a trackpad's pinch, zooms
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    // a pinch arrives as a wheel with Ctrl held, in much smaller steps
    const step = Math.max(-60, Math.min(60, e.deltaY * lines)) * (e.ctrlKey ? 0.01 : 0.002);
    const p = at(e);
    on.zoom(Math.exp(-step), p.x, p.y);
  };
  // Safari says a trackpad pinch its own way; on a phone the fingers are already counted above
  let pinchScale = 1;
  const gesture = (e: Event) => {
    e.preventDefault();
    const g = e as Event & { scale: number; clientX: number; clientY: number };
    if (e.type === 'gesturechange' && !down.size) {
      const p = at(g);
      on.zoom(g.scale / pinchScale, p.x, p.y);
    }
    pinchScale = e.type === 'gesturestart' ? 1 : g.scale;
  };

  const gone = () => { down.clear(); space = false; };
  const noMenu = (e: Event) => e.preventDefault();
  // neither a selection of the page's text nor the middle button's scrolling starts from the view
  const still = (e: Event) => e.preventDefault();
  const enter = () => { over = true; };
  const exit = () => { over = false; };
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const key = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || typing(e.target)) return;
    space = e.type === 'keydown';
    // over the view Space is for dragging: it neither scrolls nor presses whatever button was last used
    if (over || down.size) e.preventDefault();
  };

  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerenter', enter);
  el.addEventListener('pointerleave', exit);
  el.addEventListener('contextmenu', noMenu);
  el.addEventListener('mousedown', still);
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', gone);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('gesturestart', gesture);
  el.addEventListener('gesturechange', gesture);
  const unwatch = watchTaps(el, tapped);

  return {
    /** A finger or button is on the view. */
    get active() { return down.size > 0; },
    /** This press moves the picture: the right button, or Space held. */
    get panning() { return drag === 'pan'; },
    /** What a tap does: run once it is sure to be a single one, or not at all. */
    tap(run: () => void) {
      if (moved) return;
      flush();
      held = run;
      wait(DOUBLE_MS);
    },
    stop() {
      unwatch();
      clearTimeout(timer);
      held = null;
      el.style.touchAction = '';
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', exit);
      el.removeEventListener('contextmenu', noMenu);
      el.removeEventListener('mousedown', still);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', gone);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', gesture);
      el.removeEventListener('gesturechange', gesture);
    },
  };
}
export type ZoomWatch = ReturnType<typeof watchZoom>;
