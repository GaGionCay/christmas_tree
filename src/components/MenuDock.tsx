import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';

/** What stays at hand while the menu is put away: the way back to it, the music and the camera. */
export default function MenuDock({ autoRotate, onShow, onRotate, onZoom }: {
  autoRotate: boolean;
  onShow: () => void;
  onRotate: () => void;
  onZoom: (type: 'in' | 'out' | 'reset') => void;
}) {
  const { t } = useStore();
  const audio = useSyncExternalStore(audioEngine.subscribe, audioEngine.getSnapshot);
  const button = (label: string, face: string, onClick: () => void, on?: boolean) => (
    <button type="button" className={`btn h-10 w-10 !p-0 ${on ? 'btn-on' : ''}`} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>
      <span aria-hidden>{face}</span>
    </button>
  );
  const show = t('Show menu', 'Hiện menu');
  return (
    <div data-menu-dock role="group" aria-label={t('Quick controls', 'Điều khiển nhanh')}
      className="glass absolute left-2 top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-1 !bg-slate-900/55 rounded-2xl p-1 transition-opacity duration-300 starting:opacity-0 motion-reduce:transition-none lg:flex">
      <button type="button" id="menu-show" className="btn btn-gold h-10 w-10 !p-0" aria-label={show} title={`${show} ([)`}
        aria-expanded={false} aria-controls="app-menu" aria-keyshortcuts="[" onClick={onShow}>
        <span aria-hidden>☰</span>
      </button>
      {button(audio.playing ? t('Pause music', 'Tạm dừng nhạc') : t('Play music', 'Phát nhạc'), audio.playing ? '❚❚' : '▶', () => void audioEngine.toggle())}
      {button(t('Mute', 'Tắt tiếng'), audio.muted ? '🔇' : '🔊', () => audioEngine.set({ muted: !audio.muted }), audio.muted)}
      {button(t('Zoom in', 'Phóng to'), '＋', () => onZoom('in'))}
      {button(t('Zoom out', 'Thu nhỏ'), '－', () => onZoom('out'))}
      {button(t('Reset view', 'Đặt lại góc nhìn'), '⟲', () => onZoom('reset'))}
      <button type="button" className={`btn h-10 w-10 !p-0 text-xs ${autoRotate ? 'btn-on' : ''}`} aria-pressed={autoRotate} title={t('Turn the tree', 'Xoay cây')} onClick={onRotate}>360°</button>
    </div>
  );
}
