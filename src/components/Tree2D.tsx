import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card, TreePos } from '../types';
import { followDrag } from '../lib/drag';
import type { SceneProps } from '../three/TreeScene';
import { BOTTOM_Y, TOP_Y, pointOnTree, posFromFlat } from '../lib/layout';
import { foliageColor, lightColors, ornamentColors } from '../lib/colors';
import { typeOf } from '../lib/cardTypes';
import { TOPPERS } from '../lib/toppers';
import { silhouetteOf } from '../lib/archetypes';
import { flatShapes, flatTones, hasPot, isPine } from '../lib/flat';
import { boxNumber, giftAt, isLixi, slotsOf, wordsFor } from '../lib/gifts';
import TopperIcon from './TopperIcon';
import { useStore } from '../store';
import { tetHang } from '../lib/hanging';
import { watchTaps } from '../lib/tap';
import type { CatState } from '../lib/cat';
import { FULL, HUNGRY, STROKE_ME } from './FeedMenu';
import type { Petter } from '../lib/petting';
import { portions } from '../lib/feeding';
import type { DogState } from '../lib/dog';

const CAT_FACES: Record<CatState, string> = { sit: '🐈', orbit_tree: '🐈', groom_lick: '😽', face_wash: '😺', curled_sleep: '😴', warm_loaf_rest: '😌', excited_look_up: '😻', stalk: '🐈', pounce: '🐈', bat: '🐈', beg: '😺', eat: '😽', lick: '😋', refuse: '😼', ask: '🥺', stroked: '😻' };

const DOG_FACES: Record<DogState, string> = { sit: '🐕', pant: '🐶', walk: '🐕', sniff: '🐕', lie: '🐶', wiggle: '🥰', gnaw: '🐶', duck: '🐕', roll: '🐶', beg: '🥺', eat: '🐶', lick: '😋', refuse: '😌', belly: '🥰', jump: '🤩' };

/** Fallback for browsers without WebGL: same card positions, projected flat. */
export default function Tree2D({ tree, view, locked, openedGifts, onCard, onTopper, onGift, onSky, onDrag, onHover, cat, onCat, dog, onDog, feed, onFeed, petting }: SceneProps) {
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
  const [, tick] = useState(0);
  useEffect(() => {
    if (!cat && !dog) return;
    // no walking here, only resting, washing and looking up
    if (cat) cat.still = true;
    if (dog) dog.still = true;
    const clock = setInterval(() => {
      if (cat) { feed?.cat.advance(0.25, cat, { face: 0, still: true }); petting?.cat.advance(0.25, cat, { eating: !!feed?.cat.bowl, hungry: !!feed?.cat.asking, still: true }); cat.advance(0.25, dog?.playing); }
      if (dog) { feed?.dog.advance(0.25, dog, { face: 0, still: true }); petting?.dog.advance(0.25, dog, { eating: !!feed?.dog.bowl, hungry: !!feed?.dog.asking, still: true }); dog.advance(0.25); }
      tick((n) => n + 1);
    }, 250);
    return () => clearInterval(clock);
  }, [cat, dog, feed, petting]);
  const rubbed = useRef(false);
  /** A press on a pet that moves strokes it. */
  const stroke = (id: 'cat' | 'dog', e: React.PointerEvent) => {
    rubbed.current = false;
    const petter = petting?.[id] as Petter<string> | undefined, brain = id === 'cat' ? cat : dog;
    if (!petter || !brain || e.button !== 0 || !e.isPrimary) return;
    let last = { x: e.clientX, y: e.clientY };
    followDrag(e.nativeEvent, {
      move: (ev) => {
        if (!petter.stroking && !petter.start(brain, !!feed?.[id].bowl)) return;
        rubbed.current = true;
        petter.rub(Math.hypot(ev.clientX - last.x, ev.clientY - last.y), false);
        last = { x: ev.clientX, y: ev.clientY };
        tick((n) => n + 1);
      },
      drop: () => petter.end(),
      cancel: () => petter.end(),
      end: () => { petter.end(); tick((n) => n + 1); },
    });
  };
  /** The request for a stroke, or the hearts under a hand. */
  const flatHand = (id: 'cat' | 'dog', left: string) => {
    const petter = petting?.[id];
    const words = petter?.stroking ? '💕' : petter?.asking && !feed?.[id].asking && !view.openMode ? STROKE_ME[id] : '';
    return words && (
      <span role="status" data-testid={`${id}-stroke`} className="glass pointer-events-none absolute z-20 w-max -translate-x-1/2 -translate-y-[calc(100%+1.25rem)] rounded-xl px-2 py-1 text-xs" style={{ left, top: `${(py(0.28) / H) * 100}%` }}>{words}</span>
    );
  };
  /** A pet's bowl beside it, or the sign that it wants one. */
  const flatBowl = (id: 'cat' | 'dog', left: string) => {
    const feeder = feed?.[id], meal = feeder?.bowl;
    const style = { left, top: `${(py(0.28) / H) * 100}%` };
    if (meal) return (
      <span data-testid={`${id}-bowl`} data-left={meal.left} className="absolute flex -translate-x-1/2 translate-y-3 flex-col items-center text-[9px] leading-none" style={{ ...style, opacity: feeder.opacity }}>
        <span aria-hidden className={meal.food.kind === 'pate' ? 'h-1.5 rounded-t-full' : 'h-1 rounded-full'} style={{ width: `${(meal.left / portions(meal.food)) * 1.5}rem`, background: meal.food.kind === 'pate' ? '#b9775a' : '#9c6230' }} />
        <span aria-hidden className="h-2.5 w-7 rounded-b-full" style={{ background: meal.food.color }} />
        {meal.favorite && !meal.refused && <span aria-label="Món khoái khẩu" className="absolute -top-4 text-sm">💕</span>}
        {feeder.refusing && <span role="status" className="glass absolute -top-12 w-max rounded-xl px-2 py-1 text-xs">{FULL[id]}</span>}
      </span>
    );
    if (!feeder?.asking || view.openMode) return null;
    return (
      <button type="button" data-testid={`${id}-hungry`} onClick={() => onFeed?.(id)} style={style}
        className="glass hungry absolute z-20 flex w-max -translate-x-1/2 -translate-y-[calc(100%+1.25rem)] cursor-pointer flex-col items-center rounded-2xl !border-amber-300 px-2 py-1 text-xs">
        <span aria-hidden className="text-xl">🍽️</span><span role="status" className="font-semibold text-amber-200">{HUNGRY[id]}</span>
      </button>
    );
  };
  /** An emoji pet at the foot of the drawing; a tap reports where it is, for the speech bubble. */
  const flatPet = (label: string, face: string, left: string, data: Record<string, string>, tap?: (x: number, y: number) => void, named?: 'cat') => (
    <button type="button" aria-label={label} {...data}
      onPointerDown={(e) => stroke('data-cat' in data ? 'cat' : 'dog', e)}
      onClick={(e) => {
        if (rubbed.current) return;
        const box = root.current!.getBoundingClientRect(), at = e.currentTarget.getBoundingClientRect();
        tap?.(at.left + at.width / 2 - box.left, at.top - box.top + 40);
        tick((n) => n + 1);
      }}
      onPointerEnter={(e) => {
        if (!named || e.pointerType === 'touch') return;
        const box = root.current!.getBoundingClientRect(), at = e.currentTarget.getBoundingClientRect();
        onHover({ id: named, x: at.left + at.width / 2 - box.left, y: at.top - box.top + 10 });
      }}
      onPointerLeave={() => named && onHover(null)}
      className="absolute flex h-11 w-11 touch-none select-none -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center text-3xl"
      style={{ left, top: `${(py(0.28) / H) * 100}%` }}>
      <span aria-hidden>{face}</span>
    </button>
  );
  const sky = useRef(onSky);
  sky.current = onSky;
  // the card in hand and where it has got to
  const [held, setHeld] = useState<{ id: string; pos: TreePos } | null>(null);
  const drawing = useRef<HTMLDivElement>(null);
  const abandonDrag = useRef<(() => void) | null>(null);
  // the click the browser sends when a drag lets go must not count as one
  const wasDrag = useRef(false);
  useEffect(() => () => abandonDrag.current?.(), []);
  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, card: Card) => {
    wasDrag.current = false;
    if (!onDrag || e.button !== 0 || !e.isPrimary || abandonDrag.current) return;
    const at = e.currentTarget.getBoundingClientRect();
    // where on the card it was taken hold of, so that it does not jump to the pointer
    const gripX = e.clientX - (at.left + at.width / 2), gripY = e.clientY - (at.top + at.height / 2);
    let pos: TreePos | null = null;
    abandonDrag.current = followDrag(e, {
      move: (ev) => {
        const box = drawing.current!.getBoundingClientRect();
        if (!box.width || !box.height) return;
        const X = ((ev.clientX - gripX - box.left) / box.width) * W, Y = ((ev.clientY - gripY - box.top) / box.height) * H;
        pos = posFromFlat(shape, (X - W / 2) / 100, (H - 40 - Y) / 100, card.pos);
        wasDrag.current = true;
        setHeld({ id: card.id, pos });
      },
      drop: () => { if (pos) onDrag(card.id, pos); },
      cancel: () => setHeld(null),
      end: () => { setHeld(null); abandonDrag.current = null; },
    });
  };
  // only the bare background is sky: the drawing and the buttons on it are not
  useEffect(() => watchTaps(root.current!, (e) => {
    if (!sky.current || !(e.target as Element).hasAttribute('data-sky')) return;
    const rect = root.current!.getBoundingClientRect();
    sky.current(e.clientX - rect.left, e.clientY - rect.top);
  }), []);
  return (
    <div ref={root} data-sky className="flex h-full items-center justify-center p-4">
      <div ref={drawing} data-sky className="relative h-full max-h-[620px]" style={{ aspectRatio: `${W}/${H}`, maxWidth: '100%' }}>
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
        {tree.decor.includes('gifts') && slotsOf(tree).map((slot) => {
          const open = openedGifts.includes(slot);
          const lixi = isLixi(tree);
          const { one: [en, vi] } = wordsFor(tree);
          const n = boxNumber(tree, slot);
          const label = open ? t(`${en} ${n}, opened`, `${vi} ${n}, đã mở`) : t(`Open ${en.toLowerCase()} ${n}`, `Mở ${vi.toLowerCase()} ${n}`);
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
        {cat && flatHand('cat', '92%')}
        {dog && flatHand('dog', '8%')}
        {cat && flatBowl('cat', '92%')}
        {dog && flatBowl('dog', '8%')}
        {cat && flatPet(t('Pet the cat', 'Vuốt Nhím'), CAT_FACES[cat.state], '92%', { 'data-cat': cat.state }, onCat, 'cat')}
        {dog && flatPet(t('Fuss the corgi', 'Vỗ về cún'), DOG_FACES[dog.state], '8%', { 'data-dog': dog.state }, onDog)}
        {tree.cards.map((c) => {
          const [x, y] = pointOnTree(shape, held?.id === c.id ? held.pos : c.pos);
          const type = typeOf(tree, c.category, lang);
          const hang = tetHang(c.shape, tree.occasion, tree.boxes);
          const label = role === 'received' && !progress.opened.includes(c.id) ? t(`A surprise from ${c.from || '♥'}`, `Bất ngờ từ ${c.from || '♥'}`) : c.title;
          return (
            <button key={c.id} onPointerDown={(e) => startDrag(e, c)} title={label}
              // keyboard clicks (detail 0) always count
              onClick={(e) => { if (!wasDrag.current || e.detail === 0) onCard(c.id); }} aria-label={label}
              data-state={view.opened.has(c.id) ? 'opened' : 'unopened'} data-hang={hang ?? c.shape}
              className={`absolute flex ${hang ? `hang hang-${hang}` : 'h-9 w-9 rounded-full border-2 bg-slate-900 pointer-coarse:h-11 pointer-coarse:w-11'} -translate-x-1/2 -translate-y-1/2 items-center justify-center ${onDrag ? 'cursor-grab touch-none select-none' : 'cursor-pointer'} ${held?.id === c.id ? 'z-10 cursor-grabbing' : ''} ${view.opened.has(c.id) ? 'card-opened' : `card-unopened ${view.openMode ? 'sway' : ''}`}`}
              style={{ left: `${(px(x) / W) * 100}%`, top: `${(py(Math.max(BOTTOM_Y, y)) / H) * 100}%`, borderColor: hang ? undefined : type.color, '--glow': type.color, ...(view.opened.has(c.id) ? { boxShadow: `0 0 ${view.focusId === c.id ? 8 : 2}px ${type.color}` } : {}) } as CSSProperties}>
              {type.icon}
            </button>
          );
        })}
      </div>
    </div>
  );
}
