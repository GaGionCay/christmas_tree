import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import type { Card } from '../types';
import { Modal, tint, tintText } from './ui';
import { typeOf } from '../lib/cardTypes';
import CardImage from './CardImage';
import { TREE_FILE_FEATURES } from '../data/settings';

function Invite({ card }: { card: Card }) {
  const { t, lang, progress, answer } = useStore();
  const [slot, setSlot] = useState('');
  const reply = progress.rsvp[card.id];
  const inv = card.invite ?? { time: '', location: '', slots: [] };
  const send = (status: 'accepted' | 'declined') => {
    answer(card.id, { status, slot: status === 'accepted' ? slot || undefined : undefined, at: new Date().toISOString() });
    if (status === 'accepted') audioEngine.chime(true);
  };
  const when = [card.date && new Date(`${card.date}T00:00`).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }), inv.time].filter(Boolean).join(' · ');

  return (
    <div className="space-y-3 rounded-2xl border border-purple-300/40 bg-gradient-to-br from-purple-500/20 to-rose-400/10 p-4">
      {when && <p>🗓️ {when}</p>}
      {inv.location && <p>📍 {inv.location}</p>}
      {inv.slots.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('Pick a time', 'Chọn giờ')}>
          {inv.slots.map((s) => (
            <button key={s} className={`btn ${(slot || reply?.slot) === s ? 'btn-on' : ''}`} aria-pressed={(slot || reply?.slot) === s} onClick={() => setSlot(s)}>{s}</button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn btn-gold flex-1" onClick={() => send('accepted')}>💜 {t('Yes, I’m in!', 'Đồng ý nha!')}</button>
        <button className="btn" onClick={() => send('declined')}>{t('Can’t this time', 'Để dịp khác')}</button>
      </div>
      <div role="status" className="text-sm">
        {reply && <p className="font-semibold text-purple-200">{reply.status === 'accepted' ? t('✅ Accepted', '✅ Đã nhận lời') : t('Declined', 'Đã từ chối')}{reply.slot && ` · ${reply.slot}`}</p>}
      </div>
      <p className="text-xs text-slate-400">
        {t('Your answer stays on this device: tell them yourself 💬', 'Câu trả lời chỉ lưu trên máy này: nhắn cho người ấy nhé 💬')}
      </p>
    </div>
  );
}

export default function CardModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, lang, tree, progress, markOpened } = useStore();
  const card = tree.cards.find((c) => c.id === id);

  useEffect(() => { markOpened(id); audioEngine.chime(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!card) return null;
  const m = typeOf(tree, card.category, lang);
  const opened = tree.cards.filter((c) => progress.opened.includes(c.id)).length;
  return (
    <Modal label={card.title} onClose={onClose}>
      <article className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider" style={tintText(m.color)}>{m.icon} {m.name}</p>
        <h2 className="pr-10 font-serif text-2xl font-bold">{card.title}</h2>
        <p className="text-xs text-slate-400">{t('From', 'Từ')} {card.from || '♥'}{card.date && card.category !== 'invite' && ` · ${card.date}`}</p>
        {card.image && <CardImage image={card.image} alt={card.title} className="mx-auto max-h-[55dvh] max-w-full rounded-2xl border-4" style={{ borderColor: `${m.color}80` }} />}
        {!card.image && card.imageOmitted && <p className="rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm text-amber-100">📷 {TREE_FILE_FEATURES.json
          ? t('This card has a photo that could not be sent with the link. Ask the sender for the JSON file: it keeps photos in full resolution.', 'Thiệp này có ảnh nhưng không gửi kèm link được. Hãy xin người gửi file JSON: file này giữ ảnh đúng độ phân giải gốc.')
          : t('This card has a photo that could not be sent with the link. Ask the sender to send you the photo.', 'Thiệp này có ảnh nhưng không gửi kèm link được. Hãy nhờ người gửi gửi riêng ảnh cho bạn.')}</p>}
        {card.message && <p className="whitespace-pre-wrap rounded-2xl border p-4 font-serif leading-relaxed" style={tint(m.color)}>{card.message}</p>}
        {card.category === 'invite' && <Invite key={card.id} card={card} />}
      </article>
      <p className="mt-4 text-center text-xs text-slate-400">{t(`${opened} / ${tree.cards.length} cards opened`, `Đã mở ${opened} / ${tree.cards.length} thiệp`)}</p>
    </Modal>
  );
}
