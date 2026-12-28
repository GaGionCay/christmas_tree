// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { followDrag } from './drag';
import { posFromFlat, pointOnTree } from './layout';
import { recordMove, undoable, type Move } from './moves';

const at = (h: number, a = 0) => ({ h, a });
const move = (from: number, to: number, via: Move['via'], time: number, id = 'x'): Move => ({ id, from: at(from), to: at(to), via, at: time });

describe('move history', () => {
  it('counts one run of the slider as one move, and each drag as its own', () => {
    let h = recordMove([], move(0.1, 0.2, 'slider', 0));
    h = recordMove(h, move(0.2, 0.3, 'slider', 100));
    expect(h).toEqual([move(0.1, 0.3, 'slider', 100)]);
    h = recordMove(h, move(0.3, 0.4, 'slider', 5000));
    h = recordMove(h, move(0.4, 0.5, 'drag', 5100));
    h = recordMove(h, move(0.5, 0.6, 'drag', 5200));
    expect(h).toHaveLength(4);
    expect(recordMove(h, move(0.6, 0.6, 'drag', 6000))).toHaveLength(4);
  });

  it('offers no undo for a card that is gone or was moved some other way', () => {
    const h = [move(0.1, 0.2, 'drag', 0, 'a'), move(0.1, 0.5, 'drag', 1, 'b')];
    expect(undoable(h, [{ id: 'a', pos: at(0.2) }, { id: 'b', pos: at(0.5) }])).toHaveLength(2);
    expect(undoable(h, [{ id: 'a', pos: at(0.2) }])).toEqual([h[0]]);
    expect(undoable(h, [{ id: 'a', pos: at(0.7) }])).toEqual([]);
  });
});

describe('a point of the flat drawing', () => {
  it('leads back to the place it was drawn from, on the same side of the tree', () => {
    for (const shape of ['pine', 'gingerbread_house', 'blossom_tet'] as const) {
      for (const pos of [at(0.3, 0.4), at(0.6, -0.9), at(0.45, 2.7)]) {
        const [x, y] = pointOnTree(shape, pos);
        const back = posFromFlat(shape, x, y, pos);
        const [x2, y2] = pointOnTree(shape, back);
        expect(x2).toBeCloseTo(x, 1);
        expect(y2).toBeCloseTo(y, 5);
        expect(Math.sign(Math.cos(back.a))).toBe(Math.sign(Math.cos(pos.a)));
      }
    }
  });
});

describe('following a drag', () => {
  const pointer = (type: string, pointerId: number, clientX = 0, clientY = 0) =>
    window.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY }));
  const start = () => {
    const h = { move: vi.fn(), drop: vi.fn(), cancel: vi.fn(), end: vi.fn() };
    followDrag({ pointerId: 1, clientX: 0, clientY: 0 }, h);
    return h;
  };
  const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

  it('ignores a small wobble and every other finger', () => {
    const h = start();
    pointer('pointermove', 1, 3, 3);
    pointer('pointermove', 2, 200, 200);
    pointer('pointerup', 2);
    pointer('pointercancel', 2);
    expect(h.move).not.toHaveBeenCalled();
    expect(h.end).not.toHaveBeenCalled();
    pointer('pointermove', 1, 30, 0);
    pointer('pointerup', 1);
    expect([h.move.mock.calls.length, h.drop.mock.calls.length, h.cancel.mock.calls.length, h.end.mock.calls.length]).toEqual([1, 1, 0, 1]);
    pointer('pointermove', 1, 90, 0);
    expect(h.move).toHaveBeenCalledTimes(1);
  });

  it('puts things back on Escape, and stays over until the release', () => {
    const h = start(), other = vi.fn();
    window.addEventListener('keydown', other);
    pointer('pointermove', 1, 30, 0);
    escape();
    pointer('pointermove', 1, 60, 0);
    expect([h.cancel.mock.calls.length, h.end.mock.calls.length, h.move.mock.calls.length]).toEqual([1, 0, 1]);
    expect(other).not.toHaveBeenCalled();
    pointer('pointerup', 1);
    expect(h.drop).not.toHaveBeenCalled();
    expect(h.end).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', other);
  });

  it('gives up on a cancelled touch or a lost window', () => {
    for (const lose of [() => pointer('pointercancel', 1), () => window.dispatchEvent(new Event('blur'))]) {
      const h = start();
      pointer('pointermove', 1, 30, 0);
      lose();
      expect([h.cancel.mock.calls.length, h.drop.mock.calls.length, h.end.mock.calls.length]).toEqual([1, 0, 1]);
    }
  });
});
