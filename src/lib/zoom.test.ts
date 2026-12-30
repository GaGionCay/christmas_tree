// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { clearBar, homeDistance, homeFov } from '../three/camera';
import { CLOSEST, HOME_VIEW, applyView, backOf, clampView, limitsAt, panBy, zoomAt, type View } from './zoom';
import { DOUBLE_MS, watchZoom } from './zoomGesture';

const LIMITS = limitsAt(11.25);

/** The camera as the scene sets it up for a stage of this size, and where a world point lands on it. */
function stage(width: number, height: number) {
  const camera = new THREE.PerspectiveCamera(homeFov(width, height), width / height, 0.1, 100);
  camera.position.set(0, 3.7, homeDistance(width, height));
  camera.lookAt(0, 2.65, 0);
  camera.updateMatrixWorld();
  clearBar(camera, width, height, new THREE.Vector3(0, 2.65, 0), 3.7);
  const framing = { zoom: camera.zoom, offsetY: camera.view?.enabled ? camera.view.offsetY : 0 };
  return (view: View, at: THREE.Vector3) => {
    applyView(camera, width, height, framing, view);
    const p = at.clone().project(camera);
    return [(p.x + 1) / 2, (1 - p.y) / 2] as const;
  };
}

describe('zooming toward a point', () => {
  // the star, a cat at the front, and a house far behind: depth makes no difference
  const points = [new THREE.Vector3(0, 5.3, 0), new THREE.Vector3(1.9, 0.5, 2.1), new THREE.Vector3(-4, 1, -14)];
  for (const [name, width, height] of [['a desktop', 1100, 830], ['a phone with the framing slid up', 375, 560]] as const) {
    it(`keeps what is under the pointer under it on ${name}, in and out again`, () => {
      const seen = stage(width, height);
      for (const point of points) {
        const [px, py] = seen(HOME_VIEW, point);
        let view = HOME_VIEW;
        for (const z of [1.3, 2, 2.4, 1.5, 1.1]) {
          view = zoomAt(view, z, px, py, LIMITS);
          const [x, y] = seen(view, point);
          expect(x).toBeCloseTo(px, 5);
          expect(y).toBeCloseTo(py, 5);
        }
      }
    });
  }

  it('magnifies by as much as asked', () => {
    const seen = stage(1100, 830), a = new THREE.Vector3(0, 3, 0), b = new THREE.Vector3(1, 3, 0);
    const wide = (view: View) => seen(view, b)[0] - seen(view, a)[0];
    expect(wide(zoomAt(HOME_VIEW, 2, 0.5, 0.5, LIMITS)) / wide(HOME_VIEW)).toBeCloseTo(2, 5);
  });

  it('goes close enough for a pet, and steps no further back than before', () => {
    expect(zoomAt(HOME_VIEW, 99, 0.5, 0.5, LIMITS).z).toBeCloseTo(CLOSEST);
    expect(zoomAt(HOME_VIEW, 0.01, 0.5, 0.5, LIMITS).z).toBeCloseTo(11.25 / 20);
  });

  it('comes back to the framing it started with, and only the camera goes further', () => {
    const inside = zoomAt(HOME_VIEW, 2.4, 0.9, 0.1, LIMITS);
    expect(zoomAt(inside, 1, 0.2, 0.7, LIMITS)).toEqual(HOME_VIEW);
    const out = zoomAt(inside, 0.8, 0.2, 0.7, LIMITS);
    expect(out).toEqual({ z: 0.8, x: 0, y: 0 });
    expect(backOf(out)).toBeCloseTo(1.25);
    expect(backOf(inside)).toBe(1);
  });

  it('never lets a drag carry the window off the picture', () => {
    const view = zoomAt(HOME_VIEW, 2, 0.5, 0.5, LIMITS);
    expect(panBy(view, 50, 50, LIMITS)).toMatchObject({ x: 0, y: 0 });
    expect(panBy(view, -50, -50, LIMITS)).toMatchObject({ x: 0.5, y: 0.5 });
    expect(panBy(HOME_VIEW, 0.3, -0.3, LIMITS)).toEqual(HOME_VIEW);
    // a smaller stage with less zoom to give pulls the window back inside
    expect(clampView({ z: 2.4, x: 0.58, y: 0.58 }, { min: 0.5, max: 2 })).toEqual({ z: 2, x: 0.5, y: 0.5 });
  });
});

describe('the gestures', () => {
  let el: HTMLDivElement;
  const on = { zoom: vi.fn(), pan: vi.fn(), double: vi.fn(), rotate: vi.fn(), grab: vi.fn(), busy: vi.fn(() => false) };
  let watch: ReturnType<typeof watchZoom>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    el = document.body.appendChild(document.createElement('div'));
    watch = watchZoom(el, on);
  });
  afterEach(() => { watch.stop(); el.remove(); vi.useRealTimers(); });

  const send = (type: string, id: number, x: number, y: number, button = 0) => {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button, buttons: button === 2 ? 2 : 1 });
    Object.defineProperty(e, 'pointerId', { value: id });
    el.dispatchEvent(e);
  };
  const tap = (x: number, y: number, run: () => void) => {
    send('pointerdown', 1, x, y);
    send('pointerup', 1, x, y);
    watch.tap(run);
  };

  it('runs a single tap once no second one can follow', () => {
    const run = vi.fn();
    tap(100, 100, run);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(DOUBLE_MS);
    expect(run).toHaveBeenCalledOnce();
  });

  it('counts a double tap as a zoom and as no tap at all', () => {
    const first = vi.fn(), second = vi.fn();
    tap(100, 100, first);
    tap(104, 102, second);
    vi.advanceTimersByTime(1000);
    expect(on.double).toHaveBeenCalledExactlyOnceWith(104, 102);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('takes two taps far apart as two taps', () => {
    const first = vi.fn(), second = vi.fn();
    tap(100, 100, first);
    tap(300, 100, second);
    vi.advanceTimersByTime(DOUBLE_MS);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    expect(on.double).not.toHaveBeenCalled();
  });

  const dragged = (button = 0) => {
    send('pointerdown', 1, 100, 100, button);
    send('pointermove', 1, 130, 90, button);
    send('pointermove', 1, 140, 90, button);
    send('pointerup', 1, 140, 90, button);
  };
  const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));

  it('turns with a drag, which is no tap', () => {
    const run = vi.fn();
    dragged();
    watch.tap(run);
    vi.advanceTimersByTime(1000);
    expect(on.rotate.mock.calls).toEqual([[30, -10], [10, 0]]);
    expect(on.pan).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('moves the picture with the right button, or Space held, and turns nothing', () => {
    dragged(2);
    key('keydown');
    dragged();
    key('keyup');
    expect(on.pan.mock.calls).toEqual([[30, -10], [10, 0], [30, -10], [10, 0]]);
    expect(on.rotate).not.toHaveBeenCalled();
    dragged();
    expect(on.rotate).toHaveBeenCalled();
  });

  it('brings up no menu over the view', () => {
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('turns with the finger left after a pinch, from where it is, without a jump', () => {
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 2, 300, 100);
    send('pointerup', 2, 300, 100);
    send('pointermove', 1, 103, 100);
    expect(on.rotate).not.toHaveBeenCalled();
    send('pointermove', 1, 115, 100);
    send('pointermove', 1, 125, 104);
    expect(on.rotate.mock.calls).toEqual([[10, 4]]);
  });

  it('pinches about the middle of two fingers and follows them, which is no tap', () => {
    const run = vi.fn();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 2, 300, 100);
    expect(on.zoom).toHaveBeenLastCalledWith(2, 150, 100);
    expect(on.pan).toHaveBeenLastCalledWith(50, 0);
    send('pointerup', 2, 300, 100);
    send('pointerup', 1, 100, 100);
    watch.tap(run);
    vi.advanceTimersByTime(1000);
    expect(on.rotate).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('zooms about the pointer on the wheel, and keeps the page still', () => {
    const e = new WheelEvent('wheel', { deltaY: -60, clientX: 40, clientY: 50, cancelable: true });
    el.dispatchEvent(e);
    expect(on.zoom).toHaveBeenCalledWith(Math.exp(0.12), 40, 50);
    expect(e.defaultPrevented).toBe(true);
  });
});
