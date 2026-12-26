import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { DEFAULT_TRACK, DEFAULT_TRACK_NAME, audioEngine, isVideoTrack, volumeLocked } from '../services/audioEngine';
import { Choices, Toggle } from './ui';

export default function AudioPanel() {
  const { t } = useStore();
  const a = useSyncExternalStore(audioEngine.subscribe, audioEngine.getSnapshot);
  const isDefault = a.trackUrl === DEFAULT_TRACK;
  const use = (trackUrl: string, trackName: string) => audioEngine.set({ trackUrl, trackName, error: '' });
  return (
    <div className="space-y-4">
      <button className="btn btn-gold w-full" onClick={() => void audioEngine.toggle()}>
        {a.playing ? `❚❚ ${t('Pause', 'Tạm dừng')}` : `▶ ${t('Play', 'Phát')}`}
      </button>
      <label className="block">
        <span className="label">{t('Master volume', 'Âm lượng')} · {Math.round(a.volume * 100)}%</span>
        <input type="range" min="0" max="1" step="0.01" className="w-full accent-amber-400" value={a.volume}
          onChange={(e) => audioEngine.set({ volume: +e.target.value, muted: false })} />
      </label>
      {volumeLocked && isDefault && <p className="text-xs text-slate-400">{t('On iPhone and iPad, use the side buttons to set the music volume.', 'Trên iPhone và iPad, hãy chỉnh âm lượng nhạc bằng nút bên hông máy.')}</p>}
      <Toggle label={t('Mute everything', 'Tắt tiếng')} checked={a.muted} onChange={(muted) => audioEngine.set({ muted })} />
      <hr className="border-white/10" />
      <Choices label={t('Music', 'Nhạc')} value={isDefault ? 'default' : 'synth'}
        options={[{ value: 'default', label: `🎷 ${t('Holiday Jazz', 'Jazz Giáng sinh')}` }, { value: 'synth', label: `✨ ${t('Synthesised', 'Nhạc tổng hợp')}` }]}
        onChange={(v) => (v === 'default' ? use(DEFAULT_TRACK, DEFAULT_TRACK_NAME) : use('', ''))} />
      {isDefault && isVideoTrack(DEFAULT_TRACK) && (
        <Choices label={t('Mode', 'Chế độ')} value={a.backdrop ? 'video' : 'audio'}
          options={[{ value: 'audio', label: t('Audio Only', 'Chỉ âm thanh') }, { value: 'video', label: t('Cozy Video Backdrop', 'Video nền ấm cúng') }]}
          onChange={(v) => audioEngine.set({ backdrop: v === 'video' })} />
      )}
      {!a.trackUrl && <Toggle label={t('Ambient pad', 'Nhạc nền êm')} checked={a.pad} onChange={(pad) => audioEngine.set({ pad })} />}
      {!isDefault && <Toggle label={t('Gentle chimes', 'Tiếng chuông')} checked={a.chimes} onChange={(chimes) => audioEngine.set({ chimes })} />}
      <Toggle label={t('Fireplace 🔥', 'Lò sưởi 🔥')} checked={a.fireplace} onChange={(fireplace) => audioEngine.set({ fireplace })} />
      <Toggle label={t('Snowfall wind ❄️', 'Gió tuyết ❄️')} checked={a.snowfall} onChange={(snowfall) => audioEngine.set({ snowfall })} />
      {a.loading && <p role="status" className="text-xs text-amber-200">{t('Loading the music…', 'Đang tải nhạc…')}</p>}
      {a.error && <p role="alert" className="text-sm text-rose-300">{t('That track could not be played; using the built-in fallback.', 'Không phát được bài này; đang dùng nhạc dự phòng.')}</p>}
      {a.trackUrl && !a.playing && <p className="text-xs text-slate-400">{t('Press Play to hear it.', 'Bấm Phát để nghe.')}</p>}
    </div>
  );
}
