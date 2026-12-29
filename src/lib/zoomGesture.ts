/**
 * Wheel, trackpad pinch, two fingers, a drag once zoomed in, and the double tap, on one element. It also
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
  /** Whether a plain drag moves the picture just now. */
  canPan: () => boolean;
  /** Something else has the pointer: a card being dragged. */
  busy: () => boolean;
  /** A second finger has landed, and then the last one has lifted. */
  pinch: (on: boolean) => void;
}

export function watchZoom(el: HTMLElement, on: ZoomHandlers) {
  const down = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let panning = false, pinched = false, mayPan = false;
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
      panning = pinched = moved = false;
      mayPan = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey;
      second = !!last && e.timeStamp - last.at < DOUBLE_MS && Math.hypot(p.x - last.x, p.y - last.y) < DOUBLE_SLOP;
      if (second) clearTimeout(timer);
      else flush();
    }
    down.set(e.pointerId, p);
    if (down.size === 2) {
      pinched = moved = true;
      on.pinch(true);
    }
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
    if (!moved && Math.hypot(p.x - start.x, p.y - start.y) >= TAP_SLOP) {
      moved = true;
      panning = mayPan && on.canPan();
      // all the way from where it was pressed, so the picture stays under the finger
      if (panning) on.pan(p.x - start.x, p.y - start.y);
    } else if (panning) on.pan(p.x - was.x, p.y - was.y);
  };
  const release = (e: PointerEvent) => {
    if (!down.delete(e.pointerId) || down.size) return;
    if (pinched) on.pinch(false);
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

  const gone = () => { if (down.size && pinched) on.pinch(false); down.clear(); };

  el.addEventListener('pointerdown', press);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', gone);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('gesturestart', gesture);
  el.addEventListener('gesturechange', gesture);
  const unwatch = watchTaps(el, tapped);

  return {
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
      el.removeEventListener('pointerdown', press);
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
