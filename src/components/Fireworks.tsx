import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { audioEngine } from '../services/audioEngine';
import { stillBackground } from '../lib/motion';
import { VOLLEY_BURSTS, VOLLEY_GAP_MS, addSparks, burst, burstLimiter, distantBurst, sparkAlpha, sparkBudget, stepSparks, type Spark } from '../lib/fireworks';

export interface FireworksHandle {
  /** A burst at a point of the stage, in CSS pixels. */
  launch: (x: number, y: number) => void;
  volley: () => void;
}

/** Drawn over the tree, so the 3D and flat views share it and the bloom cannot wash it out. */
export default function Fireworks({ colors, distant: far = colors, ref }: { colors: string[]; /** Colours of the far-off ones. */ distant?: string[]; ref: Ref<FireworksHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<FireworksHandle | null>(null);
  const palette = useRef(colors);
  palette.current = colors;
  const farPalette = useRef(far);
  farPalette.current = far;
  useImperativeHandle(ref, () => ({ launch: (x, y) => show.current?.launch(x, y), volley: () => show.current?.volley() }), []);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    const still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const budget = sparkBudget(!!globalThis.matchMedia?.('(pointer: coarse)').matches);
    const allowed = burstLimiter();
    let sparks: Spark[] = [];
    let timers: number[] = [];
    let raf = 0;
    let last = 0;

    const draw = (now: number) => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      sparks = stepSparks(sparks, Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, el.clientWidth, el.clientHeight);
      ctx!.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        ctx!.globalAlpha = sparkAlpha(s);
        ctx!.fillStyle = s.color;
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, 2, 0, Math.PI * 2);
        ctx!.fill();
        if (s.dim) {
          // far-off ones trail fine rays, so they read as a starburst
          ctx!.strokeStyle = s.color;
          ctx!.lineWidth = 1;
          ctx!.beginPath();
          ctx!.moveTo(s.x, s.y);
          ctx!.lineTo(s.x - s.vx * 0.22, s.y - s.vy * 0.22);
          ctx!.stroke();
        }
      }
      // nothing left alive: stop drawing until the next burst
      raf = sparks.length ? requestAnimationFrame(draw) : 0;
    };

    const launch = (x: number, y: number) => {
      if (document.hidden || !allowed(performance.now())) return;
      audioEngine.boom(); // silent unless audio is playing and not muted
      if (!ctx) return;
      sparks = addSparks(sparks, burst(x, y, budget.burst, palette.current, still), budget.total);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(draw); }
    };
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const volley = () => {
      stop();
      const somewhere = () => launch(el.clientWidth * (0.15 + Math.random() * 0.7), el.clientHeight * (0.12 + Math.random() * 0.35));
      somewhere();
      if (!still) timers = Array.from({ length: VOLLEY_BURSTS - 1 }, (_, i) => window.setTimeout(somewhere, (i + 1) * VOLLEY_GAP_MS));
    };
    show.current = { launch, volley };

    // now and then a soft one far away, never over the middle where the tree stands
    let ambient = 0;
    const distant = () => {
      if (ctx && !document.hidden) {
        const side = Math.random() < 0.5 ? 0.04 : 0.7;
        sparks = addSparks(sparks, distantBurst(el.clientWidth * (side + Math.random() * 0.26), el.clientHeight * (0.1 + Math.random() * 0.22), budget.burst, farPalette.current), budget.total);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(draw); }
      }
      ambient = window.setTimeout(distant, 3500 + Math.random() * 4500);
    };
    if (!stillBackground()) ambient = window.setTimeout(distant, 2500);

    const hidden = () => {
      if (!document.hidden) return;
      stop();
      sparks = [];
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      stop();
      clearTimeout(ambient);
      cancelAnimationFrame(raf);
      show.current = null;
    };
  }, []);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
