import { useStore } from '../store';
import { GIFT_SLOTS, MAX_GIFT_LABEL, MAX_GIFT_NOTE, SURPRISES, SURPRISE_IDS, giftAt, setGift, slotsOf, wordsFor } from '../lib/gifts';
import type { GiftBox } from '../types';
import { Choices } from './ui';

/** Build Tree: what is inside each box under the tree. */
export default function GiftEditor({ slot: picked, onSlot, onPreview }: { slot: number; onSlot: (slot: number) => void; onPreview: (slot: number) => void }) {
  const { t, tree, setTree, progress, closeGifts } = useStore();
  const { icon, one, many: [manyEn, manyVi] } = wordsFor(tree);
  const slots = slotsOf(tree);
  const slot = slots.includes(picked) ? picked : slots[0];
  if (!tree.decor.includes('gifts')) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-slate-300">{t(`There are no ${manyEn} under this tree yet.`, `Dưới gốc cây này chưa có ${manyVi}.`)}</p>
        <button type="button" className="btn w-full" onClick={() => setTree((x) => ({ ...x, decor: [...x.decor, 'gifts'] }))}>{icon} {t(`Put ${manyEn} under the tree`, `Đặt ${manyVi} dưới cây`)}</button>
      </div>
    );
  }
  const box = giftAt(tree, slot);
  const opened = progress.gifts ?? [];
  const patch = (p: Partial<GiftBox>) => {
    setTree((x) => setGift(x, { ...giftAt(x, slot), ...p }));
    if (opened.includes(slot)) closeGifts([slot]);
  };
  return (
    <>
      <Choices label={t(...one)} value={String(slot)} onChange={(v) => onSlot(Number(v))}
        options={slots.map((i, n) => ({ value: String(i), label: `${SURPRISES[giftAt(tree, i).surprise].icon} ${n + 1}` }))} />
      {slots.length < GIFT_SLOTS && (
        <button type="button" className="btn w-full" onClick={() => setTree(({ giftSlots: _, ...x }) => x)}>➕ {t(`Put all ${GIFT_SLOTS} ${manyEn} under the tree`, `Đặt đủ ${GIFT_SLOTS} ${manyVi} dưới cây`)}</button>
      )}
      <Choices label={t('Surprise inside', 'Bất ngờ bên trong')} value={box.surprise} onChange={(surprise) => patch({ surprise })}
        options={SURPRISE_IDS.map((id) => ({ value: id, label: `${SURPRISES[id].icon} ${t(...SURPRISES[id].name)}` }))} />
      <label className="block"><span className="label">{t('Badge or voucher (optional)', 'Phiếu quà / huy hiệu (không bắt buộc)')}</span>
        <input className="input" maxLength={MAX_GIFT_LABEL} value={box.label ?? ''} onChange={(e) => patch({ label: e.target.value || undefined })} />
      </label>
      <label className="block"><span className="label">{t('Note inside (optional)', 'Lời nhắn trong hộp (không bắt buộc)')}</span>
        <textarea className="input min-h-20" maxLength={MAX_GIFT_NOTE} value={box.note ?? ''} onChange={(e) => patch({ note: e.target.value || undefined })} />
      </label>
      {(box.color || box.ribbon) && (
        <button type="button" className="btn w-full" onClick={() => patch({ color: undefined, ribbon: undefined })}>🎨 {t('Use the tree’s box colours', 'Dùng màu hộp theo cây')}</button>
      )}
      <button type="button" className="btn w-full" onClick={() => onPreview(slot)}>▶ {t('Preview the surprise', 'Xem thử bất ngờ')}</button>
      {opened.length > 0 && (
        <button type="button" className="btn w-full" onClick={() => closeGifts()}>↺ {t(`Close all ${manyEn} (${opened.length} opened)`, `Đóng lại tất cả ${manyVi} (${opened.length} đã mở)`)}</button>
      )}
    </>
  );
}
