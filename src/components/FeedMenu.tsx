/** What to put in a pet's bowl. Always in Vietnamese. */
import { useEffect, useRef } from 'react';
import { MENU, type Food, type PetId } from '../data/food';

export const FEED_TITLE: Record<PetId, string> = { cat: 'Cho Nhím ăn', dog: 'Cho cún ăn' };
export const HUNGRY: Record<PetId, string> = { cat: 'Nhím đói rồi!', dog: 'Cún đói rồi!' };
export const FULL: Record<PetId, string> = { cat: 'Nhím no rồi 😼', dog: 'Cún no rồi 🐶' };
export const STROKE_ME: Record<PetId, string> = { cat: 'Vuốt Nhím đi 🥺', dog: 'Gãi bụng cún nào 🐶' };

export default function FeedMenu({ pet, onPick, onClose }: { pet: PetId; onPick: (food: Food) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('[data-food]')?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [pet]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} role="dialog" aria-label={FEED_TITLE[pet]}
      className="glass pop absolute bottom-[calc(5rem+var(--sab))] left-1/2 z-30 w-[min(92%,20rem)] -translate-x-1/2 rounded-2xl p-3 short:bottom-[calc(0.5rem+var(--sab))]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-amber-200">🍽️ {FEED_TITLE[pet]}</h2>
        <button type="button" className="btn !px-2 !py-1" aria-label="Đóng" onClick={onClose}>✕</button>
      </div>
      {MENU[pet].map((group) => (
        <div key={group.kind}>
          <p className="label">{group.icon} {group.label}</p>
          <div className="grid grid-cols-2 gap-2">
            {group.brands.map((brand) => (
              <button key={brand.name} type="button" data-food className="btn !justify-start text-xs" style={{ borderColor: brand.color }}
                onClick={() => onPick({ kind: group.kind, ...brand })}>
                <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: brand.color }} />
                {brand.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
