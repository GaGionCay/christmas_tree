import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audioEngine';
import { blobToDataUrl } from '../lib/media';
import { MAX_VOICE_SECONDS, MIC_MESSAGES, audioType, formatClock, micError, pickRecorderType, recordingBlocker, type MicError } from '../lib/voice';

type Phase = 'idle' | 'requesting' | 'recording' | 'saving';

export default function VoiceRecorder({ hasVoice, onDone, onBusy }: {
  /** A note is already attached: the button offers to record over it. */
  hasVoice: boolean;
  onDone: (dataUrl: string, durationSec: number) => void;
  /** True from the tap until the recording is attached, so the card is not saved without it. */
  onBusy: (busy: boolean) => void;
}) {
  const { t, lang } = useStore();
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<MicError | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const release = useRef<(() => void) | null>(null);
  /** performance.now() marks of the recording, so its length does not depend on timer ticks. */
  const startedAt = useRef(0);
  const stoppedAt = useRef(0);
  const stop = () => {
    if (recorder.current?.state !== 'recording') return;
    stoppedAt.current = performance.now();
    recorder.current.stop();
  };
  /** Changes when the editor closes, so a late permission answer or recording is thrown away. */
  const session = useRef(0);
  const callbacks = useRef({ onDone, onBusy });
  callbacks.current = { onDone, onBusy };

  const cleanUp = () => {
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
    release.current?.();
    release.current = null;
  };
  const finish = (failed?: MicError) => {
    cleanUp();
    setPhase('idle');
    setError(failed ?? null);
    callbacks.current.onBusy(false);
  };

  useEffect(() => () => {
    session.current++;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    cleanUp();
    callbacks.current.onBusy(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      const elapsed = (performance.now() - startedAt.current) / 1000;
      setSeconds(elapsed);
      if (elapsed >= MAX_VOICE_SECONDS) stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  const start = async () => {
    const blocker = recordingBlocker({
      secure: window.isSecureContext !== false,
      getUserMedia: !!navigator.mediaDevices?.getUserMedia,
      recorder: typeof MediaRecorder !== 'undefined',
    });
    if (blocker) return setError(blocker);
    const mine = ++session.current;
    setError(null);
    setSeconds(0);
    setPhase('requesting');
    callbacks.current.onBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session.current !== mine) return stream.getTracks().forEach((track) => track.stop());
      release.current = audioEngine.hold(); // or the background music ends up in the recording
      const type = pickRecorderType((x) => !!MediaRecorder.isTypeSupported?.(x));
      const mr = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 96_000 });
      recorder.current = mr;
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onerror = () => { mr.onstop = null; finish('failed'); };
      mr.onstop = async () => {
        if (session.current !== mine) return;
        // the browser can also stop on its own, for example when the microphone is unplugged
        const durationSec = Math.min(((stoppedAt.current || performance.now()) - startedAt.current) / 1000, MAX_VOICE_SECONDS);
        setPhase('saving');
        cleanUp();
        try {
          const stored = audioType(mr.mimeType || chunks[0]?.type || type || 'audio/webm') ?? 'audio/webm';
          const blob = new Blob(chunks, { type: stored });
          if (!blob.size) return finish('failed');
          const url = await blobToDataUrl(blob);
          if (session.current !== mine) return;
          callbacks.current.onDone(url, durationSec);
          finish();
        } catch { finish('failed'); }
      };
      stoppedAt.current = 0;
      mr.start(); // no timeslice: one complete file
      startedAt.current = performance.now();
      setPhase('recording');
    } catch (e) {
      stream?.getTracks().forEach((track) => track.stop());
      if (session.current === mine) finish(micError(e));
    }
  };

  const recording = phase === 'recording';
  return (
    <div className="space-y-1">
      <button type="button" className={`btn w-full ${recording ? 'btn-on' : ''}`} disabled={phase === 'requesting' || phase === 'saving'}
        onClick={() => (recording ? stop() : void start())}>
        {recording ? `■ ${t('Stop recording', 'Dừng ghi âm')}`
          : hasVoice ? `🎙️ ${t('Record again', 'Ghi âm lại')}`
            : `🎙️ ${t('Record a voice note (max 5 min)', 'Ghi âm lời nhắn (tối đa 5 phút)')}`}
      </button>
      <div role="status" className="text-xs">
        {phase === 'requesting' && <p className="animate-pulse text-amber-200">{t('Asking for microphone permission…', 'Đang xin quyền dùng micro…')}</p>}
        {recording && <p className="font-mono text-rose-300"><span className="animate-pulse">●</span> {t('Recording', 'Đang ghi âm')} {formatClock(seconds)} / {formatClock(MAX_VOICE_SECONDS)}</p>}
        {phase === 'saving' && <p className="text-amber-200">{t('Preparing the preview…', 'Đang chuẩn bị bản nghe thử…')}</p>}
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{MIC_MESSAGES[error][lang === 'vi' ? 1 : 0]}</p>}
    </div>
  );
}
