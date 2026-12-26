import { useState } from 'react';
import { useStore } from '../store';
import { MAX_CARD_TYPES, allTypes, removeType, saveType } from '../lib/cardTypes';
import { tint } from './ui';
import CardTypeForm from './CardTypeForm';

/** Card types: how many cards use each, and create, edit, recolour and delete your own. */
export default function CardTypeManager() {
  const { t, lang, tree, setTree } = useStore();
  /** null: closed. '': a new type. Otherwise the id being edited. */
  const [editing, setEditing] = useState<string | null>(null);
  /** A type in use waiting to be deleted, and where its cards will go. */
  const [deleting, setDeleting] = useState<{ id: string; to: string } | null>(null);
  const current = tree.cardTypes.find((x) => x.id === editing);
  const types = allTypes(tree, lang);
  const used = (id: string) => tree.cards.filter((c) => c.category === id).length;
  const count = (n: number) => t(`${n} card(s)`, `${n} thiệp`);
  const remove = (id: string, to: string) => {
    setTree((x) => removeType(x, id, to));
    if (editing === id) setEditing(null);
    setDeleting(null);
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">{t('Memories, wishes and invites are built in. Add your own kinds here.', 'Kỷ niệm, lời chúc và thiệp mời có sẵn. Thêm loại của riêng bạn ở đây.')}</p>
      <ul className="space-y-1" aria-label={t('Card types', 'Loại thiệp')}>
        {types.map((type) => (
          <li key={type.id} className="space-y-2 rounded-lg border p-1" style={tint(type.color)}>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate px-1 text-sm">{type.icon} {type.name}</span>
              <span className="shrink-0 text-xs text-slate-300">{count(used(type.id))}</span>
              {type.custom ? (
                <>
                  <button className="btn !px-2 !py-1" onClick={() => { setEditing(type.id); setDeleting(null); }} aria-label={`${t('Edit type', 'Sửa loại')} ${type.name}`}>✎</button>
                  <button className="btn !px-2 !py-1" aria-label={`${t('Delete type', 'Xóa loại')} ${type.name}`} onClick={() => {
                    if (used(type.id)) return setDeleting({ id: type.id, to: 'wish' });
                    if (confirm(t(`Delete the type “${type.name}”?`, `Xóa loại “${type.name}”?`))) remove(type.id, 'wish');
                  }}>🗑</button>
                </>
              ) : (
                <span className="shrink-0 px-1 text-[11px] text-slate-400">{t('built in', 'có sẵn')}</span>
              )}
            </div>
            {deleting?.id === type.id && (
              <div role="group" aria-label={t('Delete card type', 'Xóa loại thiệp')} className="space-y-2 rounded-lg bg-slate-950/60 p-2">
                <label className="block text-xs">{t(`${used(type.id)} card(s) use this type. Move them to:`, `${used(type.id)} thiệp đang dùng loại này. Chuyển sang:`)}
                  <select className="input mt-1" value={types.some((x) => x.id === deleting.to) ? deleting.to : 'wish'} onChange={(e) => setDeleting({ id: type.id, to: e.target.value })}>
                    {types.filter((x) => x.id !== type.id).map((x) => <option key={x.id} value={x.id}>{x.icon} {x.name}</option>)}
                  </select>
                </label>
                <div className="flex gap-2">
                  <button className="btn btn-gold flex-1" onClick={() => remove(type.id, deleting.to)}>{t('Move cards and delete', 'Chuyển thiệp và xóa')}</button>
                  <button className="btn" onClick={() => setDeleting(null)}>{t('Cancel', 'Hủy')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === null || (editing && !current) ? (
        <button className="btn w-full" disabled={tree.cardTypes.length >= MAX_CARD_TYPES} onClick={() => setEditing('')}>＋ {t('New card type', 'Tạo loại thiệp mới')}</button>
      ) : (
        <CardTypeForm key={editing} type={current} cardCount={current ? used(current.id) : 0} onCancel={() => setEditing(null)} onSave={(type) => { setTree((x) => saveType(x, type)); setEditing(null); }} />
      )}
    </div>
  );
}
