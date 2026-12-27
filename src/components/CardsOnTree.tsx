import { useEffect, useRef, type ReactNode } from 'react';
import { useStore } from '../store';
import type { Category } from '../types';
import { allTypes, typeOf } from '../lib/cardTypes';
import { tint } from './ui';

/** The individual cards hanging on the tree: add, place, delete, and edit in place under the selected row. */
export default function CardsOnTree({ selectedId, onSelect, editor, onAdd }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The form of the selected card. */
  editor: ReactNode;
  onAdd: (category: Category) => void;
}) {
  const { t, lang, tree, setTree, removeCard } = useStore();
  const row = useRef<HTMLLIElement>(null);
  // a card picked on the tree may be further down the list
  useEffect(() => { row.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); }, [selectedId]);
  const place = (p: { h?: number; a?: number }) =>
    setTree((x) => ({ ...x, cards: x.cards.map((c) => (c.id === selectedId ? { ...c, pos: { ...c.pos, ...p } } : c)) }));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {allTypes(tree, lang).map((type) => (
          <button key={type.id} className="btn !py-1 text-xs" style={tint(type.color)} onClick={() => onAdd(type.id)}>+ {type.icon} {type.name}</button>
        ))}
      </div>
      <p className="text-xs text-slate-400">{t('Pick a card here or on the tree to edit it. To move cards, switch the tree to Arrange: drag a card, or select it and click a new spot.', 'Chọn thiệp ở đây hoặc trên cây để sửa. Để di chuyển thiệp, chuyển cây sang Sắp xếp: kéo thiệp, hoặc chọn rồi bấm vào chỗ mới.')}</p>
      {/* no scroll area of its own: the panel scrolls, so an open form is never boxed in */}
      <ul className="space-y-1" aria-label={t('Cards on the tree', 'Thiệp trên cây')}>
        {tree.cards.map((c) => {
          const open = c.id === selectedId;
          return (
            <li key={c.id} ref={open ? row : undefined} className={`rounded-lg border p-1 ${open ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10'}`}>
              <div className="flex items-center gap-1">
                <button type="button" className="min-h-8 min-w-0 flex-1 cursor-pointer truncate px-1 text-left text-sm pointer-coarse:min-h-11" aria-expanded={open} aria-controls={open ? 'card-inline-editor' : undefined} onClick={() => onSelect(open ? null : c.id)}>
                  {typeOf(tree, c.category, lang).icon} {c.title}{c.placeholder && <span className="ml-1 text-[10px] text-amber-300">{t('sample', 'gợi ý')}</span>}
                </button>
                <button type="button" className="btn !px-2 !py-1" aria-label={`${t('Remove', 'Xóa')} ${c.title}`}
                  onClick={() => confirm(t(`Remove “${c.title}”?`, `Xóa “${c.title}”?`)) && removeCard(c.id)}>🗑</button>
              </div>
              {open && (
                <div id="card-inline-editor" className="mt-1 space-y-3 border-t border-white/10 px-1 pb-1 pt-2">
                  <div className="space-y-1">
                    <label className="block text-xs">{t('Height', 'Độ cao')}
                      <input type="range" min="0.02" max="0.86" step="0.01" className="w-full accent-amber-400" value={c.pos.h} onChange={(e) => place({ h: +e.target.value })} /></label>
                    <label className="block text-xs">{t('Around the tree', 'Xoay quanh cây')}
                      <input type="range" min={-Math.PI} max={Math.PI} step="0.02" className="w-full accent-amber-400" value={Math.atan2(Math.sin(c.pos.a), Math.cos(c.pos.a))} onChange={(e) => place({ a: +e.target.value })} /></label>
                  </div>
                  {editor}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
