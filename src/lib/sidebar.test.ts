import { afterEach, describe, expect, it, vi } from 'vitest';
import { canHoldCanvas } from './sidebar';

const stage = (width: number, height: number, zoomed = false) =>
  ({ querySelector: () => (zoomed ? {} : null), getBoundingClientRect: () => ({ width, height }) }) as unknown as Element;

describe('holding the canvas while the menu moves', () => {
  afterEach(() => vi.restoreAllMocks());
  it('does so only where the wider canvas shows the same picture', () => {
    expect(canHoldCanvas(stage(1066, 699), false)).toBe(true);
    expect(canHoldCanvas(stage(1366, 699), true)).toBe(true);
    // the narrower of the two would be framed differently
    expect(canHoldCanvas(stage(724, 700), false)).toBe(false);
    expect(canHoldCanvas(stage(1024, 700), true)).toBe(false);
    expect(canHoldCanvas(stage(1066, 699, true), false)).toBe(false);
    expect(canHoldCanvas(null, false)).toBe(false);
  });
});
