/** How far a pointer may wander and still count as a tap rather than a drag. */
export const TAP_SLOP = 8;

/**
 * Reports taps that start on `el`: one finger or the main button, without dragging. Orbiting and pinching
 * are not taps. Returns a function that stops watching.
 */
export function watchTaps(el: HTMLElement, onTap: (e: PointerEvent) => void): () => void {
  const down = new Set<number>();
  let start: { id: number; x: number; y: number } | null = null;
  const press = (e: PointerEvent) => {
    down.add(e.pointerId);
    start = down.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };
  const move = (e: PointerEvent) => {
    // a drag that comes back to where it began is still a drag
    if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) >= TAP_SLOP) start = null;
  };
  const release = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return;
    move(e);
    const tapped = start?.id === e.pointerId;
    if (tapped) start = null;
    if (tapped && e.type === 'pointerup') onTap(e);
  };
  el.addEventListener('pointerdown', press);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  return () => {
    el.removeEventListener('pointerdown', press);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
  };
}
