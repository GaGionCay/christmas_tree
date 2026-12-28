import { useEffect, useRef } from 'react';
import type { Occasion } from '../types';
import { occasionLook } from '../lib/occasion';

/** What drifts down over the tree: snow, gold confetti or blossom petals. */
export default function Particles({ occasion }: { occasion?: Occasion }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { particles, falling } = occasionLook(occasion);
    const snow = particles === 'snow';
    const bits = Array.from({ length: snow ? 130 : 70 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.4, v: Math.random() * 0.05 + 0.02, p: Math.random() * 6, c: falling[i % falling.length] }));
    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.clearRect(0, 0, w, h);
      for (const f of bits) {
        f.y = (f.y + f.v * dt) % 1;
        const x = f.x * w + Math.sin(now / 1500 + f.p) * 14, y = f.y * h;
        ctx.globalAlpha = 0.25 + f.r * 0.22;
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
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [occasion]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
