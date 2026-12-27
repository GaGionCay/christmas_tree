import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import type { Category } from '../types';
import { allTypes, typeOf } from '../lib/cardTypes';
import { moveCard } from '../lib/cards';
import { tint } from './ui';

/** The individual cards hanging on the tree: add, edit, reorder, place and delete. */
export default function CardsOnTree({ selectedId, onSelect, onEdit, onAdd }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (id: string) => void;
  onAdd: (category: Category) => void;
}) {
  const { t, lang, tree, setTree, removeCard } = useStore();
  const selected = tree.cards.find((c) => c.id === selectedId);
  const row = useRef<HTMLLIElement>(null);
  // a card picked on the tree may be further down the list
  useEffect(() => { row.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [selectedId]);
  const place = (p: { h?: number; a?: number }) =>
    setTree((x) => ({ ...x, cards: x.cards.map((c) => (c.id === selectedId ? { ...c, pos: { ...c.pos, ...p } } : c)) }));
  const reorder = (id: string, by: -1 | 1) => setTree((x) => ({ ...x, cards: moveCard(x.cards, id, by) }));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {allTypes(tree, lang).map((type) => (
          <button key={type.id} className="btn !py-1 text-xs" style={tint(type.color)} onClick={() => onAdd(type.id)}>+ {type.icon} {type.name}</button>
        ))}
      </div>
      <p className="text-xs text-slate-400">{t('Tap a card on the tree to select it. To move cards, switch the tree to Arrange: drag a card, or select it and click a new spot. The arrows change the order cards are listed in.', 'Chạm vào thiệp trên cây để chọn. Để di chuyển thiệp, chuyển cây sang Sắp xếp: kéo thiệp, hoặc chọn rồi bấm vào chỗ mới. Mũi tên đổi thứ tự trong danh sách.')}</p>
      <ul className="max-h-60 space-y-1 overflow-y-auto" aria-label={t('Cards on the tree', 'Thiệp trên cây')}>
        {tree.cards.map((c, i) => (
          <li key={c.id} ref={c.id === selectedId ? row : undefined} className={`flex items-center gap-1 rounded-lg border p-1 ${c.id === selectedId ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10'}`}>
            <button className="min-w-0 flex-1 cursor-pointer truncate px-1 text-left text-sm pointer-coarse:min-h-11" aria-pressed={c.id === selectedId} onClick={() => onSelect(c.id === selectedId ? null : c.id)}>
              {typeOf(tree, c.category, lang).icon} {c.title}{c.placeholder && <span className="ml-1 text-[10px] text-amber-300">{t('sample', 'gợi ý')}</span>}
            </button>
            <button className="btn !px-1.5 !py-1" disabled={i === 0} onClick={() => reorder(c.id, -1)} aria-label={`${t('Move up', 'Đưa lên')} ${c.title}`}>↑</button>
            <button className="btn !px-1.5 !py-1" disabled={i === tree.cards.length - 1} onClick={() => reorder(c.id, 1)} aria-label={`${t('Move down', 'Đưa xuống')} ${c.title}`}>↓</button>
            <button className="btn !px-2 !py-1" onClick={() => onEdit(c.id)} aria-label={`${t('Edit', 'Sửa')} ${c.title}`}>✎</button>
            <button className="btn !px-2 !py-1" aria-label={`${t('Remove', 'Xóa')} ${c.title}`}
              onClick={() => confirm(t(`Remove “${c.title}”?`, `Xóa “${c.title}”?`)) && removeCard(c.id)}>🗑</button>
          </li>
        ))}
      </ul>
      {selected && (
        <div className="space-y-1 rounded-xl border border-white/10 p-2">
          <label className="block text-xs">{t('Height', 'Độ cao')}
            <input type="range" min="0.02" max="0.86" step="0.01" className="w-full accent-amber-400" value={selected.pos.h} onChange={(e) => place({ h: +e.target.value })} /></label>
          <label className="block text-xs">{t('Around the tree', 'Xoay quanh cây')}
            <input type="range" min={-Math.PI} max={Math.PI} step="0.02" className="w-full accent-amber-400" value={Math.atan2(Math.sin(selected.pos.a), Math.cos(selected.pos.a))} onChange={(e) => place({ a: +e.target.value })} /></label>
        </div>
      )}
    </div>
  );
}
