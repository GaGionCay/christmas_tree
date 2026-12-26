import { useState } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { partnerLabel } from '../lib/workspace';
import type { Tree } from '../types';
import { Modal, Toggle } from './ui';

/** Greets someone who arrived through a gift link. The gift is already saved when this shows. */
export default function WelcomeGift({ gift, onOpen, onLater }: { gift: Tree; onOpen: () => void; onLater: () => void }) {
  const { t } = useStore();
  const [music, setMusic] = useState(!audioEngine.getSnapshot().muted);
  const name = gift.fromName.trim() || t('someone special', 'một người đặc biệt');
  const title = t(`You received a Christmas tree from ${name}`, `Bạn nhận được một cây thông Noel từ ${name}`);
  const open = () => {
    // started inside the click, which is what lets the browser play sound
    if (music && !audioEngine.getSnapshot().playing) void audioEngine.toggle();
    onOpen();
  };
  return (
    <Modal label={title} onClose={onLater}>
      <div className="space-y-4 text-center">
        <div aria-hidden className="text-6xl">🎄🎁</div>
        <h2 className="px-8 font-serif text-2xl font-bold text-rose-200">{title}</h2>
        {gift.note && <blockquote className="whitespace-pre-wrap rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3 font-serif italic">“{gift.note}”</blockquote>}
        <p className="text-sm text-slate-300">{t(`${gift.cards.length} cards are waiting for you`, `${gift.cards.length} tấm thiệp đang chờ bạn mở`)}</p>
        <Toggle label={t('🎵 Play music', '🎵 Bật nhạc')} checked={music} onChange={setMusic} />
        <button className="btn btn-gold w-full" onClick={open}>{t('Open Tree', 'Mở cây')}</button>
        <button className="btn w-full" onClick={onLater}>{t(`Save to ${partnerLabel(gift, t)}`, `Lưu vào ${partnerLabel(gift, t)}`)}</button>
      </div>
    </Modal>
  );
}
