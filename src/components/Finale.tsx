import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { Modal, tint, tintText } from './ui';
import { photoSrc } from '../lib/photos';
import { allTypes, typeOf } from '../lib/cardTypes';
import TopperIcon from './TopperIcon';

function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d');
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#ffd479', '#e5395a', '#22d3c5', '#ffffff', '#ff8fb3'];
    const bits = Array.from({ length: 220 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 11;
      return { x: c.width / 2, y: c.height / 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, s: 3 + Math.random() * 6, color: colors[i % colors.length], rot: Math.random() * 6 };
    });
    let raf = 0, frame = 0;
    const draw = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const b of bits) {
        b.x += b.vx; b.y += b.vy; b.vx *= 0.98; b.vy = b.vy * 0.98 + 0.18; b.rot += 0.1;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
        ctx.globalAlpha = Math.max(0, 1 - frame / 260);
        ctx.fillStyle = b.color; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
        ctx.restore();
      }
      if (++frame < 260) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); ctx.clearRect(0, 0, c.width, c.height); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60]" />;
}

/** Twinkles around the topper: left %, top %, size in px, delay in s (each delay is different). */
const SPARKLES = [[4, 18, 14, 0], [86, 8, 10, 0.45], [96, 56, 14, 0.9], [72, 86, 8, 1.35], [10, 76, 10, 0.7], [26, -4, 8, 1.6]];

export default function Finale({ celebrate, onClose, onOpenCard, onSnapshot, onGiftBack }: {
  /** Confetti and chime; off when coming back from a card. */
  celebrate: boolean;
  onClose: () => void;
  onOpenCard: (id: string) => void;
  onSnapshot: () => void;
  onGiftBack?: () => void;
}) {
  const { t, lang, tree } = useStore();
  useEffect(() => { if (celebrate) audioEngine.chime(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = allTypes(tree, lang)
    .map((type) => ({ ...type, n: tree.cards.filter((c) => c.category === type.id).length }))
    .filter((type) => type.n > 0);
  return (
    <>
      <Modal label={t('Grand finale', 'Bất ngờ cuối cùng')} onClose={onClose} wide>
        <div className="space-y-4 text-center">
          <div className="topper-shine pop">
            <span aria-hidden className="topper-aura" />
            <TopperIcon kind={tree.topper} className="topper-float h-16 w-16 text-amber-300 drop-shadow-[0_0_20px_#fcd34d]" />
            {SPARKLES.map(([left, top, size, delay]) => (
              <span key={delay} aria-hidden className="topper-spark" style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay}s` }} />
            ))}
          </div>
          <h2 className="font-serif text-3xl font-bold text-amber-200">{t('Our year, in lights', 'Một năm của tụi mình')}</h2>
          <p className="whitespace-pre-wrap font-serif text-lg leading-relaxed">{tree.finaleMessage || t('Merry Christmas. I love you.', 'Giáng Sinh vui vẻ. Thương bạn.')}</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {counts.map((type) => (
              <li key={type.id} className="min-w-24 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3"><p className="text-2xl font-bold">{type.n}</p><p className="text-xs text-slate-300">{type.icon} {type.name}</p></li>
            ))}
          </ul>
          <h3 className="text-sm font-semibold text-slate-300">{t('Every card on our tree. Tap one to read it again.', 'Tất cả thiệp trên cây. Chạm để đọc lại.')}</h3>
          <ul className="grid gap-2 text-left sm:grid-cols-2" aria-label={t('All cards', 'Tất cả thiệp')}>
            {tree.cards.map((c) => {
              const type = typeOf(tree, c.category, lang);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => onOpenCard(c.id)} className="flex h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2 text-left transition hover:border-amber-300/60">
                    {c.image
                      ? <img src={photoSrc(c.image)} alt="" referrerPolicy="no-referrer" className="h-12 w-16 shrink-0 rounded-lg object-cover object-[center_52%]" />
                      : <span aria-hidden className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg text-2xl" style={tint(type.color)}>{type.icon}</span>}
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold" style={tintText(type.color)}>{type.icon} {type.name}</span>
                      <span className="block truncate">{c.title}</span>
                      {c.date && <span className="block text-xs text-slate-400">{new Date(`${c.date}T00:00`).toLocaleDateString(lang)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap justify-center gap-2">
            {onGiftBack && <button className="btn btn-gold" onClick={onGiftBack}>🎁 {t('Create a Tree Back', 'Tạo cây tặng lại')}</button>}
            <button className="btn" onClick={onSnapshot}>📷 {t('Keep a picture of our tree', 'Lưu ảnh cây của tụi mình')}</button>
          </div>
        </div>
      </Modal>
      {celebrate && <Confetti />}
    </>
  );
}
