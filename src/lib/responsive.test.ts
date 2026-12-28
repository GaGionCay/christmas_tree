// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { homeDistance, homeFov } from '../three/camera';
import { RESTORE_WAIT_MS, watchContext } from './webgl';

const half = (fov: number) => Math.tan((fov * Math.PI) / 360);
/** Height and half width of what the camera sees at the tree, and the half width far behind it. */
const seen = (w: number, h: number) => {
  const d = homeDistance(w, h), t = half(homeFov(w, h));
  return { tall: 2 * d * t, behind: (d + 30) * t * (w / h) };
};

describe('framing on different screens', () => {
  it('leaves desktops, tablets and phones held sideways as they were', () => {
    for (const [w, h] of [[1140, 830], [880, 750], [768, 955], [820, 1000], [844, 333], [915, 355]]) {
      expect(homeFov(w, h)).toBeCloseTo(36);
      expect(homeDistance(w, h)).toBeCloseTo(Math.max(11.2, 7.6 / (w / h)));
    }
  });

  it('shows more of the town on an upright phone, with the tree no smaller', () => {
    for (const [w, h] of [[375, 743], [390, 775], [412, 846]]) {
      const before = { d: Math.max(11.2, 7.6 / (w / h)), t: half(36) };
      expect(seen(w, h).tall).toBeCloseTo(2 * before.d * before.t);
      expect(seen(w, h).behind / ((before.d + 30) * before.t * (w / h))).toBeGreaterThan(1.1);
    }
  });
});

describe('a lost graphics context', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const setUp = () => {
    vi.useFakeTimers();
    const canvas = document.createElement('canvas'), lost = vi.fn();
    watchContext(canvas, lost);
    const lose = () => {
      const e = new Event('webglcontextlost', { cancelable: true });
      canvas.dispatchEvent(e);
      return e;
    };
    return { canvas, lost, lose };
  };

  it('asks for it back, and stays in 3D if it comes', () => {
    const { canvas, lost, lose } = setUp();
    expect(lose().defaultPrevented).toBe(true);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 3);
    expect(lost).not.toHaveBeenCalled();
  });

  it('gives up only after a wait spent on screen', () => {
    const { lost, lose } = setUp();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    lose();
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 3);
    expect(lost).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    vi.advanceTimersByTime(RESTORE_WAIT_MS);
    expect(lost).toHaveBeenCalledTimes(1);
  });
});
