// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { BURSTS_PER_SECOND, VOLLEY_BURSTS, VOLLEY_GAP_MS, addSparks, burst, burstLimiter, sparkBudget, stepSparks } from './fireworks';
import { watchTaps } from './tap';

describe('fireworks', () => {
  it('lets only a few bursts through each second, and a whole volley', () => {
    const fast = burstLimiter();
    expect([0, 10, 20, 30, 1005].map(fast)).toEqual([true, true, true, false, true]);
    expect(BURSTS_PER_SECOND).toBe(3);
    const volley = burstLimiter();
    expect(Array.from({ length: VOLLEY_BURSTS }, (_, i) => volley(i * VOLLEY_GAP_MS)).every(Boolean)).toBe(true);
  });

  it('never holds more sparks than the budget, which is smaller on phones', () => {
    for (const coarse of [true, false]) {
      const { burst: size, total } = sparkBudget(coarse);
      let sparks = burst(0, 0, size, ['#fff'], false);
      for (let i = 0; i < 20; i++) sparks = addSparks(sparks, burst(0, 0, size, ['#fff'], false), total);
      expect(sparks).toHaveLength(total);
    }
    expect(sparkBudget(true).total).toBeLessThan(sparkBudget(false).total);
  });

  it('flies apart and burns out', () => {
    const sparks = stepSparks(burst(50, 50, 30, ['#fff'], false), 0.1);
    expect(sparks.some((s) => s.x !== 50)).toBe(true);
    expect(stepSparks(sparks, 5)).toEqual([]);
  });

  it('keeps still for reduced motion', () => {
    const sparks = burst(50, 50, 90, ['#fff'], true);
    const at = sparks.map((s) => [s.x, s.y]);
    expect(stepSparks(sparks, 0.5).map((s) => [s.x, s.y])).toEqual(at);
    expect(sparks.length).toBeLessThan(30);
  });
});

describe('taps', () => {
  const fire = (el: EventTarget, type: string, pointerId = 1, x = 0) =>
    el.dispatchEvent(new PointerEvent(type, { pointerId, button: 0, clientX: x, bubbles: true }));
  const watch = () => {
    const el = document.body.appendChild(document.createElement('div'));
    const tapped = vi.fn();
    const stop = watchTaps(el, tapped);
    return { el, tapped, stop };
  };

  it('counts a still press, not a drag, even one that ends where it began', () => {
    const { el, tapped, stop } = watch();
    fire(el, 'pointerdown');
    fire(el, 'pointerup', 1, 3);
    expect(tapped).toHaveBeenCalledTimes(1);
    fire(el, 'pointerdown');
    fire(el, 'pointermove', 1, 60);
    fire(el, 'pointerup');
    fire(el, 'pointerdown');
    fire(el, 'pointercancel');
    expect(tapped).toHaveBeenCalledTimes(1);
    stop();
    fire(el, 'pointerdown');
    fire(el, 'pointerup');
    expect(tapped).toHaveBeenCalledTimes(1);
  });

  it('ignores a pinch', () => {
    const { el, tapped, stop } = watch();
    fire(el, 'pointerdown', 1);
    fire(el, 'pointerdown', 2);
    fire(el, 'pointerup', 2);
    fire(el, 'pointerup', 1);
    expect(tapped).not.toHaveBeenCalled();
    stop();
  });
});
