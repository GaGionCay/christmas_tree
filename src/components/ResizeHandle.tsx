import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { PANEL, clampPanel, maxPanel } from '../lib/panel';

/**
 * The draggable inner edge of the side panel, for mouse, touch and keyboard. It lies over the panel's
 * border, not the tree, so dragging it never orbits or taps anything.
 */
export default function ResizeHandle({ width, onWidth, onDone, onDragging }: {
  width: number;
  onWidth: (width: number) => void;
  /** The width to remember, once a change is finished. */
  onDone: (width: number) => void;
  onDragging: (on: boolean) => void;
}) {
  const { t } = useStore();
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const id = e.pointerId, x = e.clientX, from = width;
    let now = from;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      // the panel is on the right, so moving left widens it
      now = clampPanel(from + x - ev.clientX, innerWidth);
      onWidth(now);
    };
    const end = (ev?: PointerEvent) => {
      if (ev && ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      document.body.style.cursor = document.body.style.userSelect = '';
      stop.current = null;
      onDragging(false);
      onDone(now);
    };
    stop.current?.();
    stop.current = () => end();
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    onDragging(true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const set = (next: number) => {
    const w = clampPanel(next, innerWidth);
    onWidth(w);
    onDone(w);
  };

  return (
    <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={t('Panel width', 'Độ rộng bảng điều khiển')}
      aria-valuenow={width} aria-valuemin={PANEL.min} aria-valuemax={maxPanel(innerWidth)}
      title={t('Drag to resize; double-click to reset', 'Kéo để đổi độ rộng; bấm đúp để về mặc định')}
      className="group absolute -left-2 bottom-6 top-6 z-10 flex w-4 cursor-col-resize touch-none items-center justify-center rounded-full transition-colors hover:bg-amber-300/10 active:bg-amber-300/20 motion-reduce:transition-none max-sm:hidden pointer-coarse:-left-4 pointer-coarse:w-8"
      onPointerDown={start} onDoubleClick={() => set(PANEL.start)}
      onKeyDown={(e) => {
        const next = { ArrowLeft: width + PANEL.step, ArrowRight: width - PANEL.step, Home: PANEL.min, End: maxPanel(innerWidth) }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        set(next);
      }}>
      <span aria-hidden className="h-12 w-1 rounded-full bg-white/25 transition-all group-hover:h-24 group-hover:bg-amber-300 group-focus-visible:bg-amber-300 group-active:bg-amber-300" />
    </div>
  );
}
