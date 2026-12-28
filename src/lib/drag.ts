import { TAP_SLOP } from './tap';

interface Press { pointerId: number; clientX: number; clientY: number }

export interface DragHandlers {
  /** Every move of the pointer once it is plainly a drag, not a tap. */
  move: (e: PointerEvent) => void;
  /** Let go after dragging. */
  drop: () => void;
  /** Escape, a cancelled touch or a lost window: what was dragged goes back. */
  cancel: () => void;
  /** The pointer is up and the gesture is over, however it went. */
  end: () => void;
}

/**
 * Follows one press until it is let go, listening to that pointer only, so a second finger cannot take
 * over. After Escape it still waits for the release, so what was held still cannot turn into another gesture.
 * Returns a function that abandons the gesture at once.
 */
export function followDrag(press: Press, handlers: DragHandlers): () => void {
  let dragging = false, cancelled = false, over = false;
  const cancel = () => {
    if (cancelled || over) return;
    cancelled = true;
    if (dragging) handlers.cancel();
  };
  const finish = () => {
    if (over) return;
    over = true;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', lost);
    window.removeEventListener('blur', abandon);
    window.removeEventListener('keydown', key, true);
    handlers.end();
  };
  const abandon = () => { cancel(); finish(); };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId || cancelled) return;
    if (!dragging && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < TAP_SLOP) return;
    dragging = true;
    handlers.move(e);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    if (dragging && !cancelled) handlers.drop();
    finish();
  };
  const lost = (e: PointerEvent) => { if (e.pointerId === press.pointerId) abandon(); };
  // ahead of the panel's own Escape, which would otherwise fold it away
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !dragging || cancelled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    cancel();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', lost);
  window.addEventListener('blur', abandon);
  window.addEventListener('keydown', key, true);
  return abandon;
}
