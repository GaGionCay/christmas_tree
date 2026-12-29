import { useEffect, type CSSProperties } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { LUCKY_WISHES, SURPRISES, boxNumber, giftAt, isLixi, wordsFor } from '../lib/gifts';
import type { Surprise } from '../types';
import { Modal, tint, tintText } from './ui';

/** Where each particle ends up (px from the mouth of the box) and when it sets off (s). */
function particles(kind: Surprise) {
  const ring = (n: number, radius: number, delay: number, turn = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + turn;
      return { x: Math.cos(a) * radius, y: Math.sin(a) * radius * 0.7 - 30, delay };
    });
  // hearts float up, snow drifts down, stars spread in a ring, fireworks go off in three rings
  if (kind === 'heart') return Array.from({ length: 16 }, (_, i) => ({ x: ((i * 67) % 240) - 120, y: -60 - ((i * 37) % 80), delay: (i % 6) * 0.09 }));
  if (kind === 'snowflake') return Array.from({ length: 22 }, (_, i) => ({ x: ((i * 53) % 280) - 140, y: 30 + ((i * 29) % 60), delay: (i % 8) * 0.1 }));
  if (kind === 'star') return ring(14, 115, 0.1);
  return [...ring(10, 60, 0), ...ring(14, 105, 0.25, 0.2), ...ring(18, 145, 0.5, 0.1)];
}

/** Unboxing: the lid flies off and the surprise bursts out. `preview` leaves the box unopened. */
export default function GiftReveal({ slot, preview, onClose }: { slot: number; preview?: boolean; onClose: () => void }) {
  const { t, tree, openGift } = useStore();
  const box = giftAt(tree, slot);
  const s = SURPRISES[box.surprise];
  const lixi = isLixi(tree);
  const { one: [en, vi] } = wordsFor(tree);
  const n = boxNumber(tree, slot);
  // a lì xì holds a lucky wish; the burst stays the one chosen for its place
  const words = lixi ? LUCKY_WISHES[slot] : s;
  useEffect(() => {
    if (!preview) openGift(slot);
    audioEngine.chime(box.surprise === 'sparkle'); // silent when muted or not playing
  }, [slot]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal label={t(`${en} ${n}`, `${vi} ${n}`)} onClose={onClose}>
      <div className="space-y-3 text-center" data-surprise={box.surprise}>
        <div aria-hidden className={`reveal reveal-${box.surprise} ${lixi ? 'lixi' : ''}`} style={{ '--wrap': box.color ?? (lixi ? '#c8102e' : s.color), '--tie': box.ribbon } as CSSProperties}>
          <span className="reveal-glow" />
          <span className="reveal-body" />
          <span className="reveal-lid" />
          <span className="reveal-icon">{s.icon}</span>
          {particles(box.surprise).map((p, i) => (
            <span key={i} className="reveal-bit" style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, animationDelay: `${0.45 + p.delay}s` } as CSSProperties}>{s.icon}</span>
          ))}
        </div>
        <h2 className="reveal-text font-serif text-2xl font-bold" style={tintText(s.color)}>{t(...words.title)}</h2>
        <p className="reveal-text text-sm text-slate-300">{t(...words.message)}</p>
        {box.label && <p className="reveal-text inline-block rounded-full border border-amber-300/60 bg-amber-300/15 px-4 py-1 text-sm font-semibold text-amber-200">🎟️ {box.label}</p>}
        {box.note && <p className="reveal-text whitespace-pre-wrap rounded-2xl border p-4 font-serif leading-relaxed" style={tint(s.color)}>{box.note}</p>}
      </div>
    </Modal>
  );
}
