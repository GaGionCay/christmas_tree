import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { clampTime, resolveDuration, validDuration } from '../lib/audioDuration';
import { formatClock } from '../lib/voice';

interface Props {
  src: string;
  /** Length measured while recording, for files that do not say how long they are. */
  durationSec?: number;
}

/**
 * The one audio player, used by the card and by the editor preview. It draws its own time readout
 * because the browser's built-in controls cannot be told the length. Background music pauses meanwhile.
 */
export default function VoicePlayer(props: Props) {
  // a new source starts from a clean state
  return <Player key={props.src} {...props} />;
}

function Player({ src, durationSec }: Props) {
  const { t } = useStore();
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [time, setTime] = useState(0);
  const [measured, setMeasured] = useState(NaN);
  /** Set while jumping far ahead to make the browser work out an unknown length. */
  const probing = useRef(false);
  const release = useRef<(() => void) | null>(null);
  const resume = () => { release.current?.(); release.current = null; };
  useEffect(() => resume, []);

  const duration = resolveDuration(measured, durationSec);
  const position = ended && duration ? duration : clampTime(time, duration);

  const endProbe = (el: HTMLAudioElement) => {
    probing.current = false;
    el.currentTime = 0;
    setTime(0);
  };
  const readLength = (el: HTMLAudioElement) => {
    setMeasured(el.duration);
    if (validDuration(el.duration)) {
      if (probing.current) endProbe(el);
    } else if (el.duration === Infinity && !validDuration(durationSec) && !probing.current && el.paused) {
      // an older recording or an upload with no stored length
      probing.current = true;
      el.currentTime = 1e101;
    }
  };

  const toggle = () => {
    const el = audio.current!;
    if (!el.paused) return el.pause();
    if (probing.current) endProbe(el);
    void el.play()?.catch((e: { name?: string }) => { if (e?.name !== 'AbortError') setState('error'); });
  };
  const seek = (to: number) => {
    audio.current!.currentTime = to;
    setTime(to);
    setEnded(false);
  };

  return (
    <div className="min-w-0 flex-1 space-y-1">
      <audio ref={audio} preload="metadata" src={src}
        onLoadedMetadata={(e) => { setState('ready'); readLength(e.currentTarget); }}
        onDurationChange={(e) => readLength(e.currentTarget)}
        onCanPlay={() => setState('ready')}
        onTimeUpdate={(e) => { if (!probing.current) setTime(e.currentTarget.currentTime); }}
        onError={() => { setState('error'); setPlaying(false); resume(); }}
        onPlay={() => { setPlaying(true); setEnded(false); release.current ??= audioEngine.hold(); }}
        onPause={() => { setPlaying(false); resume(); }}
        onEnded={(e) => {
          const el = e.currentTarget;
          if (probing.current) { setMeasured(el.currentTime); return endProbe(el); }
          if (!duration) setMeasured(el.currentTime);
          setTime(el.currentTime);
          setPlaying(false);
          setEnded(true);
          resume();
        }} />
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-2 py-1">
        <button type="button" className="btn h-8 w-8 shrink-0 !p-0" onClick={toggle} disabled={state === 'error'}
          aria-label={playing ? t('Pause audio', 'Tạm dừng âm thanh') : t('Play audio', 'Phát âm thanh')}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input type="range" className="min-w-0 flex-1 accent-amber-400" min={0} max={duration || 0} step="any" value={duration ? position : 0}
          disabled={!duration || state === 'error'} aria-label={t('Seek in audio', 'Tua âm thanh')}
          aria-valuetext={`${formatClock(position)} / ${duration ? formatClock(duration) : '--:--'}`}
          onChange={(e) => seek(+e.target.value)} />
        <span className="shrink-0 font-mono text-xs tabular-nums" data-testid="audio-time">
          {formatClock(position)} / {duration ? formatClock(duration) : '--:--'}
        </span>
      </div>
      {state === 'loading' && <p role="status" className="text-xs text-slate-400">{t('Loading audio…', 'Đang tải âm thanh…')}</p>}
      {state === 'error' && <p role="alert" className="text-xs text-rose-300">{t('This audio cannot be played here. The file may be damaged, the link dead, or the format unsupported by this browser.', 'Không phát được âm thanh này. Có thể tệp bị hỏng, link không còn, hoặc trình duyệt không hỗ trợ định dạng.')}</p>}
    </div>
  );
}
