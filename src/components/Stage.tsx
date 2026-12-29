import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import TreeFlat from './Tree2D';
import type { Hover, SceneProps } from '../three/TreeScene';
import { useStore } from '../store';
import { boxNumber, wordsFor } from '../lib/gifts';
import { probeWebgl } from '../lib/webgl';

const TreeScene = lazy(() => import('../three/TreeScene'));

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('3D view failed, using 2D fallback', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export const webglAvailable = (() => {
  if (new URLSearchParams(location.search).has('2d')) return false;
  return probeWebgl();
})();

export default function Stage(props: Omit<SceneProps, 'onHover' | 'onLost' | 'openedGifts' | 'scope'>) {
  const { t, role, progress } = useStore();
  const [hover, setHover] = useState<Hover | null>(null);
  const [lost, setLost] = useState(false);
  // the 3D view gets another go when the page is next looked at, but not for ever
  const retries = useRef(2);
  useEffect(() => {
    if (!lost) return;
    const back = () => {
      if (document.hidden || retries.current <= 0) return;
      retries.current--;
      setLost(false);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [lost]);
  const { tree, view } = props;
  const full: SceneProps = { ...props, openedGifts: progress.gifts ?? [], scope: `${role}:${props.tree.id}`, view: { ...view, hoverId: hover?.id ?? null }, onHover: setHover, onLost: () => setLost(true) };
  const flat = <TreeFlat {...full} />;

  const card = hover && tree.cards.find((c) => c.id === hover.id);
  const remaining = tree.cards.filter((c) => !progress.opened.includes(c.id)).length;
  let tip = '';
  if (hover?.id.startsWith('gift:')) {
    const slot = Number(hover.id.slice(5));
    const { icon, one: [en, vi] } = wordsFor(tree);
    const n = boxNumber(tree, slot);
    tip = full.openedGifts.includes(slot)
      ? t(`${en} ${n} · opened, tap to see it again`, `${vi} ${n} · đã mở, chạm để xem lại`)
      : t(`${en} ${n} · tap for a surprise ${icon}`, `${vi} ${n} · chạm để mở bất ngờ ${icon}`);
  } else if (card && role === 'received' && !progress.opened.includes(card.id)) {
    tip = `${t('From', 'Từ')} ${card.from || '♥'} · ${t('tap to open 🎁', 'chạm để mở 🎁')}`;
  } else if (card) {
    const msg = card.message.length > 60 ? `${card.message.slice(0, 60)}…` : card.message || card.title;
    tip = `${t('From', 'Từ')} ${card.from || '♥'}: '${msg}'`;
  } else if (hover?.id === 'topper') {
    tip = !props.locked
      ? t('Unlocked! Tap for your grand finale ✨', 'Đã mở khóa! Chạm để xem điều bất ngờ ✨')
      : tree.cards.length === 0
        ? t('🔒 Hang some cards first', '🔒 Hãy treo vài tấm thiệp trước')
        : t(`🔒 Open ${remaining} more card(s) to unlock`, `🔒 Còn ${remaining} thiệp nữa để mở khóa`);
  }

  return (
    <div className="absolute inset-0">
      {webglAvailable && !lost ? (
        <Boundary fallback={flat}>
          <Suspense fallback={<p className="flex h-full items-center justify-center text-slate-400">✨ {t('Lighting the tree…', 'Đang thắp đèn…')}</p>}>
            <TreeScene {...full} />
          </Suspense>
        </Boundary>
      ) : flat}
      {hover && tip && (
        <div role="tooltip" className="glass pointer-events-none absolute z-20 max-w-64 -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs"
          style={{ left: hover.x, top: hover.y - 14 }}>
          {tip}
        </div>
      )}
    </div>
  );
}
