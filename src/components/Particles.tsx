import { useEffect, useRef } from 'react';
import type { Occasion } from '../types';
import { occasionLook } from '../lib/occasion';
import { particleCounts, stillBackground } from '../lib/motion';

/** What drifts down over the tree: snow, gold confetti or blossom petals. */
export default function Particles({ occasion }: { occasion?: Occasion }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx || stillBackground()) return;
    const { particles, falling } = occasionLook(occasion);
    const snow = particles === 'snow';
    const count = particleCounts(occasion, !!matchMedia('(pointer: coarse)').matches);
    const bits = Array.from({ length: count.falling }, (_, i) => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.4, v: Math.random() * 0.05 + 0.02, p: Math.random() * 6, c: falling[i % falling.length] }));
    // most glints are fine dust; the first few are large enough to show their four points
    const sparkles = Array.from({ length: count.glints }, (_, i) => ({ x: Math.random(), y: Math.random() * 0.85, r: i < 26 ? Math.random() * 2.4 + 1.6 : Math.random() * 0.9 + 0.6, p: Math.random() * 6, v: Math.random() * 0.012 + 0.004 }));
    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.clearRect(0, 0, w, h);
      // gusts that come and go
      const wind = (Math.sin(now / 5200) + Math.sin(now / 1900) * 0.4) * 0.018;
      for (const f of bits) {
        f.y = (f.y + f.v * dt) % 1;
        f.x = (f.x + wind * f.r * 0.5 * dt + 1) % 1;
        // petals swirl in small loops, and fade in from the top and out near the ground
        const loop = particles === 'petals' ? 1 : 0;
        const x = f.x * w + Math.sin(now / 1500 + f.p) * 14 + loop * Math.cos(now / 900 + f.p * 2) * 16, y = f.y * h + loop * Math.sin(now / 900 + f.p * 2) * 10;
        ctx.globalAlpha = (0.25 + f.r * 0.22) * (loop ? Math.min(1, f.y * 8, (1 - f.y) * 4) : 1);
        ctx.fillStyle = f.c;
        ctx.beginPath();
        if (snow) ctx.arc(x, y, f.r, 0, Math.PI * 2);
        else {
          // both tumble; squashing one side reads as turning over
          const turn = now / 700 + f.p, flip = Math.abs(Math.sin(turn * 1.7)) * 0.8 + 0.2;
          if (particles === 'petals') ctx.ellipse(x, y, f.r * 2.6, f.r * 1.6 * flip, turn, 0, Math.PI * 2);
          else {
            const cos = Math.cos(turn), sin = Math.sin(turn), a = f.r * 2.2, b = f.r * 1.2 * flip;
            ctx.moveTo(x + a * cos - b * sin, y + a * sin + b * cos);
            ctx.lineTo(x - a * cos - b * sin, y - a * sin + b * cos);
            ctx.lineTo(x - a * cos + b * sin, y - a * sin - b * cos);
            ctx.lineTo(x + a * cos + b * sin, y + a * sin - b * cos);
          }
        }
        ctx.fill();
      }
      // golden four-pointed glints that twinkle as they drift
      ctx.fillStyle = '#ffd98a';
      for (const s of sparkles) {
        s.x = (s.x + (wind + 0.004) * dt + 1) % 1;
        s.y = (s.y - s.v * dt + 0.85) % 0.85;
        const shine = Math.max(0, Math.sin(now / 620 + s.p * 3));
        if (shine < 0.05) continue;
        const x = s.x * w, y = s.y * h;
        ctx.globalAlpha = shine * 0.85;
        if (s.r < 1.6) { ctx.fillRect(x, y, s.r * 1.6, s.r * 1.6); continue; }
        const long = s.r * (0.6 + shine), short = long * 0.22;
        ctx.beginPath();
        ctx.moveTo(x, y - long);
        ctx.lineTo(x + short, y - short);
        ctx.lineTo(x + long, y);
        ctx.lineTo(x + short, y + short);
        ctx.lineTo(x, y + long);
        ctx.lineTo(x - short, y + short);
        ctx.lineTo(x - long, y);
        ctx.lineTo(x - short, y - short);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [occasion]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
