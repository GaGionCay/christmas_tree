import { useEffect, useRef, type CSSProperties } from 'react';
import type { SceneProps } from '../three/TreeScene';
import { BOTTOM_Y, TOP_Y, pointOnTree } from '../lib/layout';
import { foliageColor, lightColors, ornamentColors } from '../lib/colors';
import { typeOf } from '../lib/cardTypes';
import { TOPPERS } from '../lib/toppers';
import { silhouetteOf } from '../lib/archetypes';
import { flatShapes, flatTones, hasPot, isPine } from '../lib/flat';
import { GIFT_SLOTS, boxWords, giftAt } from '../lib/gifts';
import TopperIcon from './TopperIcon';
import { useStore } from '../store';
import { tetHang } from '../lib/hanging';
import { watchTaps } from '../lib/tap';

/** Fallback for browsers without WebGL: same card positions, projected flat. */
export default function Tree2D({ tree, view, locked, openedGifts, onCard, onTopper, onGift, onSky }: SceneProps) {
  const { t, lang, role, progress } = useStore();
  const W = 500, H = 620;
  const px = (x: number) => W / 2 + x * 100;
  const py = (y: number) => H - 40 - y * 100;
  const fill = foliageColor(tree);
  const balls = ornamentColors(tree), bulbs = lightColors(tree);
  const topper = TOPPERS.find((x) => x.id === tree.topper)!;
  const shape = silhouetteOf(tree);
  const wide = shape === 'slim' ? 0.68 : 1;
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef(onSky);
  sky.current = onSky;
  // only the bare background is sky: the drawing and the buttons on it are not
  useEffect(() => watchTaps(root.current!, (e) => {
    if (!sky.current || !(e.target as Element).hasAttribute('data-sky')) return;
    const rect = root.current!.getBoundingClientRect();
    sky.current(e.clientX - rect.left, e.clientY - rect.top);
  }), []);
  return (
    <div ref={root} data-sky className="flex h-full items-center justify-center p-4">
      <div data-sky className="relative h-full max-h-[620px]" style={{ aspectRatio: `${W}/${H}`, maxWidth: '100%' }}>
        <svg data-sky viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
          {isPine(shape) ? [0, 1, 2, 3].map((i) => (
            <polygon key={i} fill={fill} opacity={view.openMode ? 0.4 : 0.92}
              points={`${px((-2 + i * 0.4) * wide)},${py(0.6 + i)} ${px((2 - i * 0.4) * wide)},${py(0.6 + i)} ${px(0)},${py(2.3 + i * 0.9)}`} />
          )) : flatShapes(shape, px, py).map((s, i) => (
            <path key={i} d={s.d} opacity={view.openMode ? 0.4 : 0.95} fill={flatTones(fill, balls[0])[s.fill]} />
          ))}
          {hasPot(shape) && <rect x={px(-0.4)} y={py(0.6)} width="80" height="60" rx="8" fill="#7a1f2b" />}
          {tree.decor.includes('baubles') && Array.from({ length: 22 }, (_, i) => {
            const [x, y, z] = pointOnTree(shape, { h: 0.04 + (i / 22) * 0.82, a: i * 2.39996 + 1 }, -0.1);
            const coin = tree.occasion === 'tet';
            return z > -0.2 && <circle key={`b${i}`} cx={px(x)} cy={py(y)} r={coin ? 7 : 9} fill={coin ? 'none' : balls[i % balls.length]} stroke={coin ? '#e9b949' : undefined} strokeWidth={coin ? 4 : undefined} />;
          })}
          {Array.from({ length: 70 }, (_, i) => {
            const [x, y, z] = pointOnTree(shape, { h: i / 74, a: i * 1.25 }, -0.02);
            const c = bulbs[i % bulbs.length];
            return z >= 0 && <circle key={`l${i}`} cx={px(x)} cy={py(y)} r="3.2" fill={c} style={{ filter: `drop-shadow(0 0 4px ${c})` }} />;
          })}
        </svg>
        <button onClick={onTopper} aria-label={`${t('Tree topper', 'Đỉnh cây')}: ${t(topper.en, topper.vi)}`}
          className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-[color,filter] duration-700"
          style={{ left: '50%', top: `${(py(TOP_Y + 0.25) / H) * 100}%`, color: locked ? '#6b7488' : '#ffd479', filter: locked ? 'none' : 'drop-shadow(0 0 10px #ffb52e)' }}>
          <TopperIcon kind={tree.topper} className="h-14 w-14" />
        </button>
        {tree.decor.includes('gifts') && Array.from({ length: GIFT_SLOTS }, (_, slot) => {
          const open = openedGifts.includes(slot);
          const lixi = tree.occasion === 'tet';
          const { one: [en, vi] } = boxWords(tree.occasion);
          const label = open ? t(`${en} ${slot + 1}, opened`, `${vi} ${slot + 1}, đã mở`) : t(`Open ${en.toLowerCase()} ${slot + 1}`, `Mở ${vi.toLowerCase()} ${slot + 1}`);
          const x = (slot < 3 ? -2.15 + slot * 0.62 : 0.91 + (slot - 3) * 0.62);
          const box = giftAt(tree, slot);
          return (
            <button key={`gift-${slot}`} onClick={() => onGift(slot)} title={label} aria-label={label} data-state={open ? 'opened' : 'unopened'}
              className={`gift-box ${lixi ? 'lixi' : ''} absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer pointer-coarse:h-11 pointer-coarse:w-11`}
              style={{ left: `${(px(x) / W) * 100}%`, top: `${(py(0.28) / H) * 100}%`, '--wrap': box.color ?? (lixi ? '#c8102e' : balls[slot % balls.length]), '--tie': box.ribbon } as CSSProperties}>
              <span aria-hidden className="gift-lid" />
              <span aria-hidden className="gift-body" />
            </button>
          );
        })}
        {tree.cards.map((c) => {
          const [x, y] = pointOnTree(shape, c.pos);
          const type = typeOf(tree, c.category, lang);
          const hang = tetHang(c.shape, tree.occasion);
          const label = role === 'received' && !progress.opened.includes(c.id) ? t(`A surprise from ${c.from || '♥'}`, `Bất ngờ từ ${c.from || '♥'}`) : c.title;
          return (
            <button key={c.id} onClick={() => onCard(c.id)} title={label} aria-label={label}
              data-state={view.opened.has(c.id) ? 'opened' : 'unopened'} data-hang={hang ?? c.shape}
              className={`absolute flex ${hang ? `hang hang-${hang}` : 'h-9 w-9 rounded-full border-2 bg-slate-900 pointer-coarse:h-11 pointer-coarse:w-11'} -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center ${view.opened.has(c.id) ? 'card-opened' : `card-unopened ${view.openMode ? 'sway' : ''}`}`}
              style={{ left: `${(px(x) / W) * 100}%`, top: `${(py(Math.max(BOTTOM_Y, y)) / H) * 100}%`, borderColor: hang ? undefined : type.color, '--glow': type.color, ...(view.opened.has(c.id) ? { boxShadow: `0 0 ${view.focusId === c.id ? 8 : 2}px ${type.color}` } : {}) } as CSSProperties}>
              {type.icon}
            </button>
          );
        })}
      </div>
    </div>
  );
}
