/**
 * On a phone, one small round button for each pet at the bottom right. Each opens a short menu of what can
 * be done with that pet, so that the scene is left clear the rest of the time.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PetId } from '../data/food';

/** A narrow screen, or one held sideways; anything wider keeps its labelled buttons. */
export const PHONE = '(max-width: 639.98px), (max-height: 500px) and (max-width: 1023.98px)';
const isPhone = () => globalThis.matchMedia?.(PHONE).matches ?? (innerWidth < 640 || (innerHeight <= 500 && innerWidth < 1024));
const watchPhone = (changed: () => void) => {
  const query = globalThis.matchMedia?.(PHONE);
  query?.addEventListener('change', changed);
  window.addEventListener('resize', changed);
  return () => {
    query?.removeEventListener('change', changed);
    window.removeEventListener('resize', changed);
  };
};
export const usePhone = () => useSyncExternalStore(watchPhone, isPhone);

/** How wide the column of buttons is, with its margin: a bar that stays left of it need not be cleared. */
const COLUMN = 64;

export interface PetAction { label: string; icon: string; run: () => void; disabled?: boolean }
export interface PetEntry { id: PetId; face: string; label: string; hungry: boolean; actions: PetAction[] }

export default function PetMenu({ pets }: { pets: PetEntry[] }) {
  const [open, setOpen] = useState<PetId | null>(null);
  const [lift, setLift] = useState(12);
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const shown = pets.find((p) => p.id === open);

  // above whatever bar lies along the bottom, which differs from page to page and wraps on a narrow one
  useLayoutEffect(() => {
    const measure = () => {
      const here = root.current?.getBoundingClientRect();
      if (!here) return;
      let clear = 12;
      for (const bar of document.querySelectorAll<HTMLElement>('[data-bottom-bar]')) {
        const parent = bar.offsetParent?.getBoundingClientRect();
        if (!parent || !bar.offsetHeight || parent.left + bar.offsetLeft + bar.offsetWidth <= here.right - COLUMN) continue;
        // where it lies, not where an entrance has it for the moment
        clear = Math.max(clear, here.bottom - parent.top - bar.offsetTop + 8);
      }
      setLift(clear);
    };
    measure();
    if (!globalThis.ResizeObserver) return;
    const sizes = new ResizeObserver(measure);
    for (const el of [root.current!, ...document.querySelectorAll('[data-bottom-bar]')]) sizes.observe(el);
    return () => sizes.disconnect();
  });

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const at = e.target as Node;
      // the backdrop closes on the click, so that the tap goes no further than it
      if (!box.current?.contains(at) && at !== backdrop.current) setOpen(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null); } };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-[25]">
      {shown && <div ref={backdrop} data-testid="pet-menu-backdrop" className="pointer-events-auto absolute inset-0" onClick={() => setOpen(null)} />}
      <div ref={box} className="absolute right-[calc(0.5rem+var(--sar))] flex items-end gap-2" style={{ bottom: `calc(${lift}px + var(--sab))` }}>
        {shown && (
          <div role="group" aria-label={shown.label} className="glass pop pointer-events-auto flex flex-col gap-1 rounded-2xl p-1.5">
            {shown.actions.map((a) => (
              <button key={a.label} type="button" disabled={a.disabled} className="btn !justify-start whitespace-nowrap min-h-11 text-sm"
                onClick={() => { setOpen(null); a.run(); }}>
                <span aria-hidden>{a.icon}</span> {a.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-2">
          {pets.map((p) => (
            <button key={p.id} type="button" aria-label={p.label} aria-expanded={open === p.id} data-hungry={p.hungry || undefined}
              onClick={() => setOpen(open === p.id ? null : p.id)}
              className={`btn glass pointer-events-auto relative h-12 w-12 !rounded-full !bg-slate-900/55 !p-0 text-2xl ${open === p.id ? '!border-amber-300' : ''} ${p.hungry ? 'hungry !border-amber-300' : ''}`}>
              <span aria-hidden>{p.face}</span>
              {p.hungry && <span aria-hidden className="absolute -left-1.5 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-300 text-[11px]">🍽️</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
