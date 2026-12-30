import { Component, lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { catVisibility, CAT_NAME, createCat, createCatFeeder, createCatPetter } from '../lib/cat';
import { dogSays } from '../services/dogVoice';
import { createDog, createDogFeeder, createDogPetter, dogVisibility } from '../lib/dog';
import FeedMenu, { FEED_TITLE, FULL, HUNGRY, STROKE_ME } from './FeedMenu';
import { voicesAwake, wakeVoices } from '../services/petVoice';
import { createCalls } from '../lib/petCalls';
import type { PetId } from '../data/food';
import { createPlay } from '../lib/play';
import { catSays, purrFor, purrStroke, purrWhile } from '../services/catVoice';
import { musicThemeOf } from '../services/audioEngine';
import { silhouetteOf } from '../lib/archetypes';
import TreeFlat from './Tree2D';
import type { Hover, SceneProps } from '../three/TreeScene';
import { useStore } from '../store';
import { isDesktop, watchDesktop } from '../lib/sidebar';
import { boxNumber, wordsFor } from '../lib/gifts';
import { probeWebgl } from '../lib/webgl';
import PetMenu, { usePhone, type PetEntry } from './PetMenu';

const WATCH: Record<PetId, [string, string]> = { cat: ['Watch Nhím', 'Ngắm Nhím'], dog: ['Watch Corgi', 'Ngắm Corgi'] };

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

export default function Stage(props: Omit<SceneProps, 'onHover' | 'onLost' | 'openedGifts' | 'scope' | 'cat' | 'onCat' | 'dog' | 'onDog' | 'play' | 'follow' | 'feed' | 'onFeed' | 'petting'>) {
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
  const [brain] = useState(createCat);
  brain.theme = musicThemeOf(tree.occasion);
  const catShown = useSyncExternalStore(catVisibility.subscribe, catVisibility.get);
  const [hound] = useState(createDog);
  const dogShown = useSyncExternalStore(dogVisibility.subscribe, dogVisibility.get);
  // a pet that is put away leaves its toy behind
  useEffect(() => { if (!catShown) brain.game.stop(); }, [brain, catShown]);
  useEffect(() => { if (!dogShown) hound.game.stop(); }, [hound, dogShown]);
  const yarnOut = useSyncExternalStore(brain.game.subscribe, () => brain.playing);
  const boneOut = useSyncExternalStore(hound.game.subscribe, () => hound.playing);
  const [romp] = useState(createPlay);
  const [feed] = useState(() => ({ cat: createCatFeeder(), dog: createDogFeeder() }));
  const catMeal = useSyncExternalStore(feed.cat.subscribe, feed.cat.snapshot);
  const dogMeal = useSyncExternalStore(feed.dog.subscribe, feed.dog.snapshot);
  const [menu, setMenu] = useState<PetId | null>(null);
  const [petting] = useState(() => ({ cat: createCatPetter(), dog: createDogPetter() }));
  const catHand = useSyncExternalStore(petting.cat.subscribe, petting.cat.snapshot);
  const dogHand = useSyncExternalStore(petting.dog.subscribe, petting.dog.snapshot);
  // she purrs under the hand, louder as she warms to it, and dies away after
  useEffect(() => {
    if (!petting.cat.stroking) return;
    const follow = () => purrStroke(petting.cat.warmth);
    follow();
    const clock = setInterval(follow, 100);
    return () => {
      clearInterval(clock);
      purrStroke(null);
    };
  }, [petting, catHand]);
  // up he jumps, with one happy bark
  useEffect(() => petting.dog.onRelease(() => dogSays('woof')), [petting]);
  // what keeps a pet from calling out of its own accord, read afresh each time
  const hushed = useRef({ cat: false, dog: false });
  hushed.current = {
    cat: !catShown || view.openMode || !!feed.cat.bowl || feed.cat.asking || yarnOut || petting.cat.busy || petting.cat.asking,
    dog: !dogShown || view.openMode || !!feed.dog.bowl || feed.dog.asking || petting.dog.busy || petting.dog.asking,
  };
  useEffect(() => {
    const wake = () => wakeVoices();
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);
    // only once the visitor has touched the page, or the browser would hold the sound back
    const calls = createCalls((pet) => { if (voicesAwake()) { if (pet === 'cat') catSays('meow'); else dogSays('woof'); } });
    let purrSoon: ReturnType<typeof setTimeout> | undefined;
    const off = [
      feed.cat.listen((event) => {
        if (event === 'refuse') return;
        calls.call('cat');
        // a meal ends with a meow, and then she purrs
        if (event === 'after') purrSoon = setTimeout(() => { if (voicesAwake()) purrFor(6); }, 900);
      }),
      feed.dog.listen((event) => { if (event !== 'refuse') calls.call('dog'); }),
    ];
    let last = Date.now();
    const clock = setInterval(() => {
      const now = Date.now(), seconds = (now - last) / 1000;
      last = now;
      // a hidden tab is left in peace, and its time does not count
      if (document.hidden) return calls.drop();
      const sleeping = { cat: brain.state === 'curled_sleep' || brain.state === 'warm_loaf_rest', dog: hound.state === 'lie' };
      calls.advance(Math.min(seconds, 1), { cat: !hushed.current.cat && !sleeping.cat, dog: !hushed.current.dog && !sleeping.dog });
    }, 250);
    return () => {
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
      off.forEach((stop) => stop());
      clearInterval(clock);
      clearTimeout(purrSoon);
      purrWhile(false);
    };
  }, [feed, brain, hound]);
  // she purrs for as long as she is at her yarn
  useEffect(() => purrWhile(yarnOut && catShown), [yarnOut, catShown]);
  // a game needs both of them
  useEffect(() => { if (!catShown || !dogShown) romp.stop(brain, hound); }, [romp, brain, hound, catShown, dogShown]);
  const [bubble, setBubble] = useState<{ text: string; x?: number; y?: number; who?: 'cat' | 'dog' } | null>(null);
  // the 3D view moves what is said over a pet, and the cat's name, along with it
  const follow = useRef<Partial<Record<'cat' | 'dog' | 'catAsk' | 'dogAsk' | 'catPet' | 'dogPet', HTMLElement | null>>>({});
  useEffect(() => {
    if (!bubble) return;
    const gone = setTimeout(() => setBubble(null), 2600);
    return () => clearTimeout(gone);
  }, [bubble]);
  // another tree, or a new look for this one: the pets are delighted
  const look = [tree.id, silhouetteOf(tree), tree.occasion, tree.palette].join('|');
  const seen = useRef(look);
  useEffect(() => {
    if (seen.current === look) return;
    seen.current = look;
    brain.excite();
    hound.excite();
    // one of them speaks for both
    if (catVisibility.get()) setBubble({ text: t('🐱 Ooh, a new tree! ✨', '🐱 Ôi, cây mới kìa! Nhím thích quá! ✨') });
    else if (dogVisibility.get()) setBubble({ text: t('🐶 Woof, a new tree! ✨', '🐶 Gâu, cây mới kìa! ✨') });
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
  const petCat = (x: number, y: number) => {
    const sound = brain.poke();
    // petted, she purrs, whatever the bubble says
    catSays('purr');
    setBubble({ x, y, who: 'cat', text: sound === 'meow' ? t('🐱 Meow meow! 💕', '🐱 Meo meo! Nhím đây! 💕') : t('🐱 Purr, purr… 💤', '🐱 Gru gru… Nhím thích lắm 💤') });
  };
  const petDog = (x: number, y: number) => {
    const sound = hound.poke();
    // fussed, it barks, whatever the bubble says
    dogSays('woof');
    setBubble({ x, y, who: 'dog', text: sound === 'woof' ? t('🐶 Woof woof! 💕', '🐶 Gâu gâu! 💕') : t('🐶 Hehe, more please! 🐾', '🐶 Hehe, thích quá! 🐾') });
  };
  const full: SceneProps = { ...props, cat: catShown ? brain : undefined, onCat: petCat, dog: dogShown ? hound : undefined, onDog: petDog, play: romp, follow, feed, petting, onFeed: setMenu, openedGifts: progress.gifts ?? [], scope: `${role}:${props.tree.id}`, view: { ...view, hoverId: hover?.id ?? null }, onHover: setHover, onLost: () => setLost(true) };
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
  } else if (hover?.id === 'cat') {
    tip = t('Tap to pet the cat 🐾', 'Chạm để vuốt Nhím 🐾');
  } else if (hover?.id === 'dog') {
    tip = t('Tap to fuss the corgi 🐾', 'Chạm để vỗ về cún 🐾');
  } else if (hover?.id === 'topper') {
    tip = !props.locked
      ? t('Unlocked! Tap for your grand finale ✨', 'Đã mở khóa! Chạm để xem điều bất ngờ ✨')
      : tree.cards.length === 0
        ? t('🔒 Hang some cards first', '🔒 Hãy treo vài tấm thiệp trước')
        : t(`🔒 Open ${remaining} more card(s) to unlock`, `🔒 Còn ${remaining} thiệp nữa để mở khóa`);
  }

  const pets = ([
    { id: 'dog', shown: dogShown, feeder: feed.dog, face: '🐶' },
    { id: 'cat', shown: catShown, feeder: feed.cat, face: '🐱' },
  ] as const).filter((p) => p.shown);
  // these are only read so that a change in any draws them again
  void catMeal; void dogMeal; void catHand; void dogHand;
  const flatView = !webglAvailable || lost;
  const desktop = useSyncExternalStore(watchDesktop, isDesktop);
  const phone = usePhone();
  // there is nothing to watch once that pet is put away, or without the 3D view
  const watching = props.watch && !flatView && pets.some((p) => p.id === props.watch) ? props.watch : null;
  const { onWatch, watch } = props;
  useEffect(() => { if (watch && !watching) onWatch?.(null); }, [watch, watching, onWatch]);
  const toys = (
    <>
      {dogShown && (
        <button type="button" className="btn glass pointer-events-auto !bg-slate-900/55 text-xs disabled:opacity-50" disabled={boneOut || !!feed.dog.bowl}
          onClick={() => hound.throwToy()} aria-label={t('Throw a bone', 'Ném xương')}>🦴 <span className={view.openMode && !watching ? 'max-md:sr-only' : ''}>{t('Throw a bone', 'Ném xương')}</span></button>
      )}
      {catShown && (
        <button type="button" className="btn glass pointer-events-auto !bg-slate-900/55 text-xs disabled:opacity-50" disabled={yarnOut || !!feed.cat.bowl}
          onClick={() => brain.throwToy()} aria-label={t('Throw yarn', 'Ném cuộn len cho Nhím')}>🧶 <span className={view.openMode && !watching ? 'max-md:sr-only' : ''}>{t('Throw yarn', 'Ném cuộn len cho Nhím')}</span></button>
      )}
    </>
  );
  const feedButton = ({ id, feeder, face }: (typeof pets)[number], named: boolean) => (
    <button key={id} type="button" disabled={!!feeder.bowl} onClick={() => setMenu(id)} aria-label={FEED_TITLE[id]} title={FEED_TITLE[id]}
      className={`btn glass pointer-events-auto !bg-slate-900/55 text-xs disabled:opacity-50 ${feeder.asking ? 'hungry' : ''}`}>
      {face}🍽️ {named && <span>{FEED_TITLE[id]}</span>}
    </button>
  );
  // a phone has no room for a button for each thing: one for each pet, the cat above the corgi
  const menus: PetEntry[] = [...pets].reverse().map(({ id, face, feeder }) => ({
    id, face, hungry: feeder.asking, label: id === 'cat' ? t('Nhím’s menu', 'Menu của Nhím') : t('Corgi’s menu', 'Menu của Corgi'),
    actions: [
      ...(!flatView && props.onWatch && watching !== id ? [{ icon: '👀', label: t('Watch', 'Ngắm'), run: () => props.onWatch?.(id) }] : []),
      { icon: '🍽️', label: t('Feed', 'Cho ăn'), run: () => setMenu(id), disabled: !!feeder.bowl },
      ...(!webglAvailable || lost ? [] : [id === 'cat'
        ? { icon: '🧶', label: t('Throw yarn', 'Ném cuộn len'), run: () => brain.throwToy(), disabled: yarnOut || !!feed.cat.bowl }
        : { icon: '🦴', label: t('Throw a bone', 'Ném xương'), run: () => hound.throwToy(), disabled: boneOut || !!feed.dog.bowl }]),
    ],
  }));

  return (
    <div className="absolute inset-0 overflow-clip">
      {/* Beside the menu the canvas is as wide as the window, centred on the stage and cut off at its edges,
          so that it is never resized as the menu comes and goes. What is pinned to a pet lives in here too. */}
      <div data-view-holder className="absolute inset-y-0" style={desktop && !flatView ? { left: 'calc(50% - 50vw)', width: '100vw' } : { left: 0, right: 0 }}>
        {webglAvailable && !lost ? (
          <Boundary fallback={flat}>
            <Suspense fallback={<p className="flex h-full items-center justify-center text-slate-400">✨ {t('Lighting the tree…', 'Đang thắp đèn…')}</p>}>
              <TreeScene {...full} />
            </Suspense>
          </Boundary>
        ) : flat}
        {!flatView && pets.map(({ id, feeder }) => feeder.asking && !(bubble?.who === id) && (
          // the 3D view keeps it over the pet's head
          <button key={id} type="button" data-testid={`${id}-hungry`} ref={(el) => { follow.current[`${id}Ask`] = el; }} onClick={() => setMenu(id)}
            className={`glass hungry absolute z-20 flex w-max -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center rounded-2xl !border-amber-300 px-3 py-1.5 ${feeder.first ? 'text-sm' : 'text-xs'}`}
            style={{ left: id === 'cat' ? '75%' : '25%', top: '60%' }}>
            <span className={feeder.first ? 'text-3xl' : 'text-xl'} aria-hidden>🍽️</span>
            <span role="status" className="font-semibold text-amber-200">{HUNGRY[id]}</span>
            {feeder.first && <span className="text-[11px]">Chạm để cho ăn</span>}
          </button>
        ))}
        {!flatView && pets.map(({ id, feeder }) => feeder.refusing && (
          <div key={id} role="status" ref={(el) => { follow.current[`${id}Ask`] = el; }}
            className="glass pop pointer-events-none absolute z-20 w-max -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs"
            style={{ left: id === 'cat' ? '75%' : '25%', top: '60%' }}>
            {FULL[id]}
          </div>
        ))}
        {!flatView && pets.map(({ id, feeder }) => petting[id].asking && !feeder.asking && !(bubble?.who === id) && (
          // not to be tapped: a hand goes to the pet itself
          <div key={id} role="status" data-testid={`${id}-stroke`} ref={(el) => { follow.current[`${id}Pet`] = el; }}
            className="glass pop pointer-events-none absolute z-20 w-max -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs font-semibold text-amber-200"
            style={{ left: id === 'cat' ? '75%' : '25%', top: '60%' }}>
            {STROKE_ME[id]}
          </div>
        ))}
        {catShown && (bubble?.who === 'cat' || (hover?.id === 'cat' && !feed.cat.asking && !feed.cat.refusing && !petting.cat.asking)) && (
          // one stack, so that what is said or hinted stays above the name and never over it
          <div ref={(el) => { follow.current.cat = el; }} className="pointer-events-none absolute z-20 flex w-max -translate-x-1/2 -translate-y-full flex-col items-center gap-1"
            style={bubble?.who === 'cat' ? { left: bubble.x, top: bubble.y! - 40 } : { left: hover!.x, top: hover!.y - 10 }}>
            {bubble?.who === 'cat' ? <div role="status" className="glass pop max-w-64 rounded-xl px-3 py-2 text-xs">{bubble.text}</div>
              : !bubble && <div role="tooltip" className="glass max-w-64 rounded-xl px-3 py-2 text-xs">{tip}</div>}
            <span data-testid="cat-name" className="glass rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">{CAT_NAME}</span>
          </div>
        )}
        {bubble && bubble.who !== 'cat' && (
          <div role="status" ref={(el) => { if (bubble.who) follow.current[bubble.who] = el; }} className="glass pop pointer-events-none absolute z-20 w-max max-w-64 -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs"
            style={bubble.x === undefined ? { left: '50%', top: '32%' } : { left: bubble.x, top: bubble.y! - 40 }}>
            {bubble.text}
          </div>
        )}
        {hover && tip && hover.id !== 'cat' && !(bubble && hover.id === 'dog') && (
          <div role="tooltip" className="glass pointer-events-none absolute z-20 max-w-64 -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs"
            style={{ left: hover.x, top: hover.y - 14 }}>
            {tip}
          </div>
        )}
      </div>
      {watching ? (
        <>
          {/* on a phone the top is where a pet's sign goes, above its head: the way out is down beside the pet buttons */}
          <button type="button" className={`btn btn-gold absolute z-20 min-h-12 text-base font-bold shadow-lg ${phone
            ? 'bottom-[calc(0.75rem+var(--sab))] left-[calc(0.5rem+var(--sal))] px-5'
            : 'left-1/2 top-3 -translate-x-1/2 px-8'}`} onClick={() => props.onWatch?.(null)}>
            ✕ {t('Exit', 'Thoát')}
          </button>
          {/* in one row along the bottom, below the pet */}
          {!phone && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[calc(0.75rem+var(--sab))] z-[5] flex justify-center gap-2 px-2">
              {toys}
              {pets.map((p) => feedButton(p, false))}
            </div>
          )}
        </>
      ) : !phone && (
        <>
          {webglAvailable && !lost && (dogShown || catShown) && (
            // between the two pets, just above the bar along the bottom; Open Cards has its progress there, and
            // then they stand up the right-hand side
            <div className={`pointer-events-none absolute z-[5] flex gap-2 ${view.openMode
              ? 'right-[calc(0.5rem+var(--sar))] top-36 flex-col items-end short:left-[calc(0.5rem+var(--sal))] short:right-auto short:top-28'
              : 'inset-x-0 bottom-[calc(4.75rem+var(--sab))] justify-center short:bottom-[calc(0.75rem+var(--sab))]'}`}>
              {toys}
            </div>
          )}
          {pets.length > 0 && (
            // up the right-hand side, clear of the pets and their bowls
            <div className={`pointer-events-none absolute right-[calc(0.5rem+var(--sar))] top-36 z-[5] flex flex-col items-end gap-2 short:top-24 ${view.openMode ? 'top-60' : ''}`}>
              {pets.map((p) => (
                <div key={p.id} className="flex gap-1.5">
                  {!flatView && props.onWatch && (
                    <button type="button" className="btn glass pointer-events-auto !bg-slate-900/55 text-xs" onClick={() => props.onWatch?.(p.id)}>
                      👀 {t(WATCH[p.id][0], WATCH[p.id][1])}
                    </button>
                  )}
                  {feedButton(p, true)}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {phone && pets.length > 0 && <PetMenu key={`${role}:${tree.id}:${watching}`} pets={menus} />}
      {menu && (menu === 'cat' ? catShown : dogShown) && (
        <FeedMenu pet={menu} onClose={() => setMenu(null)} onPick={(food) => {
          // the games stop for a meal
          romp.stop(brain, hound);
          feed[menu].serve(food);
          setMenu(null);
        }} />
      )}
    </div>
  );
}
