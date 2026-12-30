import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { tint } from './ui';
import { allTypes, typeOf } from '../lib/cardTypes';
import CardImage from './CardImage';

export type View = 'explore' | 'build' | 'cards' | 'gallery' | 'library';

export interface SidebarProps {
  view: View;
  onView: (v: View) => void;
  onNewTree: () => void;
  onOpenCard: (id: string) => void;
  autoRotate: boolean;
  onRotate: () => void;
  onZoom: (type: 'in' | 'out' | 'reset') => void;
  /** Puts the menu away, where it is a column beside the tree. */
  onHide: () => void;
}

export default function Sidebar(p: SidebarProps) {
  const { t, tree, lang, setLang, progress, role, partner, mineEmpty } = useStore();
  const mine = role === 'mine';
  const empty = !mine && !partner;
  const audio = useSyncExternalStore(audioEngine.subscribe, audioEngine.getSnapshot);
  const all: [View, string, string][] = [
    ['explore', '🎄', t('Explore Tree', 'Khám phá cây')],
    ['build', '🛠️', t('Build Tree', 'Trang trí cây')],
    ['cards', '💌', t('Edit Cards', 'Sửa thiệp')],
    ['gallery', '🎁', t('Gift Gallery', 'Kho quà tặng')],
    ['library', '📚', mine ? t('My Trees', 'Cây đã lưu') : t('Received Gifts', 'Quà đã nhận')],
  ];
  // with no tree of your own there is only the saved list, to restore a backup from
  const nav = all.filter(([id]) => !empty && (mine ? !mineEmpty || id === 'library' : id !== 'build' && id !== 'cards'));
  // a gift shows only what has been opened
  const known = tree.cards.filter((c) => progress.opened.includes(c.id));
  const recent = known.slice(-6).reverse();
  const locked = tree.cards.length - known.length;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto overscroll-contain p-4 short:gap-2">
      <header className="flex items-center gap-3 lg:gap-2">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-300/15 text-2xl text-amber-300 drop-shadow-[0_0_10px_#fcd34d]">★</span>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-xl font-bold leading-tight lg:text-lg">MerryConnect</h1>
          <p className="text-xs text-slate-400">{t('Holiday Wishes', 'Lời chúc mùa lễ')}</p>
        </div>
        <button className="btn !px-2 !py-1 text-xs" onClick={() => setLang(lang === 'en' ? 'vi' : 'en')} aria-label={t('Switch to Vietnamese', 'Chuyển sang tiếng Anh')}>
          {lang === 'en' ? 'VI' : 'EN'}
        </button>
        <button type="button" id="menu-hide" className="btn !px-2 !py-1 text-xs max-lg:hidden" onClick={p.onHide} aria-label={t('Hide menu', 'Ẩn menu')}
          title={`${t('Hide menu', 'Ẩn menu')} ([)`} aria-expanded aria-controls="app-menu" aria-keyshortcuts="[">
          <span aria-hidden>«</span>
        </button>
      </header>

      {mine && <button className="btn btn-gold shrink-0" onClick={p.onNewTree}>＋ {t('New Tree', 'Tạo cây mới')}</button>}

      <nav className="flex flex-col gap-1">
        {nav.map(([id, icon, label]) => (
          <button key={id} onClick={() => p.onView(id)} aria-current={p.view === id ? 'page' : undefined}
            className={`btn !justify-start ${p.view === id ? 'btn-on' : '!border-transparent !bg-transparent hover:!bg-white/10'}`}>
            <span aria-hidden>{icon}</span> {label}
          </button>
        ))}
      </nav>

      {!mine && !empty && (
        <section>
          <h2 className="label">{t('Cards in your gift', 'Thiệp trong quà')}</h2>
          {tree.cards.length === 0 && <p className="text-xs text-slate-500">{t('No cards yet.', 'Chưa có thiệp nào.')}</p>}
          <ul className="mb-2 flex flex-wrap gap-1" aria-label={t('Cards by type', 'Số thiệp theo loại')}>
            {allTypes(tree, lang).map((type) => {
              const n = known.filter((c) => c.category === type.id).length;
              // built-in types with no card would only add noise
              return (n > 0 || type.custom) && <li key={type.id} className="rounded-full border px-2 py-0.5 text-[11px]" style={tint(type.color)} title={type.name}>{type.icon} {type.name} · {n}</li>;
            })}
          </ul>
          <div className="grid grid-cols-3 gap-2">
            {recent.map((c) => {
              const type = typeOf(tree, c.category, lang);
              return (
              <button key={c.id} onClick={() => p.onOpenCard(c.id)} title={c.title}
                className="relative aspect-square cursor-pointer overflow-hidden rounded-xl border" style={tint(type.color)}>
                {c.image ? <CardImage compact image={c.image} className="h-full w-full object-cover object-[center_52%]" /> : <span className="text-2xl">{type.icon}</span>}
                <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/75 px-1 text-[10px]">{c.title}</span>
                {!progress.opened.includes(c.id) && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_6px_#fcd34d]" />}
              </button>
              );
            })}
          </div>
          {locked > 0 && (
            <p className="mt-2 rounded-xl border border-dashed border-rose-300/30 p-2 text-center text-xs text-slate-400">
              🔒 {t(`${locked} more to discover on the tree`, `Còn ${locked} thiệp chờ bạn trên cây`)}
            </p>
          )}
        </section>
      )}

      <div className="mt-auto space-y-2">
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/50 p-2">
          <button className="btn h-9 w-9 !p-0" onClick={() => void audioEngine.toggle()} aria-label={audio.playing ? t('Pause music', 'Tạm dừng nhạc') : t('Play music', 'Phát nhạc')}>
            {audio.playing ? '❚❚' : '▶'}
          </button>
          <div className="min-w-0 flex-1 text-xs">
            <p className="truncate font-medium" title={audio.trackName || undefined}>{audio.trackName || 'Holiday Acoustics'}</p>
            <p className="text-slate-400">• {audio.loading ? t('Loading…', 'Đang tải…') : audio.error && audio.playing ? t('Track unavailable: built-in music', 'Lỗi bài nhạc: phát nhạc dự phòng') : audio.playing ? t('Playing', 'Đang phát') : t('Paused', 'Tạm dừng')}</p>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1">
          <button className={`btn !px-0 text-xs ${p.autoRotate ? 'btn-on' : ''}`} aria-pressed={p.autoRotate} onClick={p.onRotate}>360°</button>
          <button className="btn !px-0" onClick={() => p.onZoom('in')} aria-label={t('Zoom in', 'Phóng to')}>＋</button>
          <button className="btn !px-0" onClick={() => p.onZoom('out')} aria-label={t('Zoom out', 'Thu nhỏ')}>－</button>
          <button className="btn !px-0" onClick={() => p.onZoom('reset')} aria-label={t('Reset view', 'Đặt lại góc nhìn')}>⟲</button>
          <button className={`btn !px-0 ${audio.muted ? 'btn-on' : ''}`} aria-pressed={audio.muted} aria-label={t('Mute', 'Tắt tiếng')} onClick={() => audioEngine.set({ muted: !audio.muted })}>
            {audio.muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>
    </div>
  );
}
