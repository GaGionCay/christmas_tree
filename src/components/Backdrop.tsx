import { useEffect, useRef, useSyncExternalStore } from 'react';
import { audioEngine, videoShown } from '../services/audioEngine';

/** Holds the engine's media element behind the whole app; it stays mounted so sound never restarts. */
export default function Backdrop() {
  const a = useSyncExternalStore(audioEngine.subscribe, audioEngine.getSnapshot);
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = audioEngine.media();
    el.className = 'h-full w-full scale-105 object-cover opacity-35 pointer-fine:blur-[3px]';
    holder.current!.append(el);
  }, []);
  return (
    <div aria-hidden className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden ${videoShown(a) ? '' : 'hidden'}`}>
      <div ref={holder} className="h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/30 to-slate-950/60" />
    </div>
  );
}
