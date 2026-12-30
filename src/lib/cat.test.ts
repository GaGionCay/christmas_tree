// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAT_HOME, createCat, restPose, type CatState } from './cat';
import { themeMismatch } from './occasion';
import { CAT_POSES, buildCat } from '../three/cat';
import { catSays } from '../services/catVoice';
import { audioEngine } from '../services/audioEngine';

/** Lets the cat live for a while, and notes what it did, in order. */
const live = (cat: ReturnType<typeof createCat>, seconds: number) => {
  const seen: CatState[] = [];
  for (let i = 0; i < seconds * 10; i++) {
    cat.advance(0.1);
    if (cat.state !== seen.at(-1)) seen.push(cat.state);
  }
  return seen;
};
const until = (cat: ReturnType<typeof createCat>, state: CatState) => { for (let i = 0; cat.state !== state && i < 2000; i++) cat.advance(0.1); expect(cat.state).toBe(state); };

afterEach(() => { vi.unstubAllGlobals(); audioEngine.set({ muted: false }); });

describe('how the cat spends its time', () => {
  it('curls up at Noel and only lounges at Tết', () => {
    expect([restPose('noel'), restPose('tet')]).toEqual(['curled_sleep', 'warm_loaf_rest']);
    const noel = live(createCat(), 70);
    expect(noel).toEqual(expect.arrayContaining(['orbit_tree', 'groom_lick', 'face_wash', 'curled_sleep']));
    expect(noel).not.toContain('warm_loaf_rest');
    const tet = createCat();
    tet.theme = 'tet';
    const seen = live(tet, 200);
    expect(seen).toContain('warm_loaf_rest');
    expect(seen).not.toContain('curled_sleep');
  });

  it('uncurls at once when Tết arrives', () => {
    const cat = createCat();
    until(cat, 'curled_sleep');
    cat.theme = 'tet';
    expect(cat.state).toBe('warm_loaf_rest');
  });

  it('goes all the way round the tree and comes home', () => {
    const cat = createCat();
    until(cat, 'orbit_tree');
    const angles = [cat.angle];
    while (cat.state === 'orbit_tree') { cat.advance(0.1); angles.push(cat.angle); }
    expect(Math.max(...angles) - CAT_HOME).toBeGreaterThan(6.2);
    expect(cat.angle).toBe(CAT_HOME);
  });

  it('looks up at a new tree, then carries on from where it was', () => {
    const cat = createCat();
    until(cat, 'orbit_tree');
    live(cat, 5);
    const at = cat.angle;
    cat.excite();
    expect([cat.state, cat.angle]).toEqual(['excited_look_up', at]);
    live(cat, 4.2);
    expect(cat.state).toBe('orbit_tree');
    expect(cat.angle).toBeGreaterThanOrEqual(at);
  });

  it('meows and purrs by turns, and only purrs when resting', () => {
    const cat = createCat();
    expect([cat.poke(), cat.poke(), cat.poke()]).toEqual(['meow', 'purr', 'meow']);
    until(cat, 'curled_sleep');
    expect([cat.poke(), cat.poke()]).toEqual(['purr', 'purr']);
  });

  it('does not set off walking with motion reduced', () => {
    const cat = createCat();
    cat.still = true;
    expect(live(cat, 70)).not.toContain('orbit_tree');
  });

  it('is posed differently asleep and lounging', () => {
    const curl = CAT_POSES.curled_sleep, loaf = CAT_POSES.warm_loaf_rest;
    expect(curl.tailCurl).toBeGreaterThan(loaf.tailCurl);
    expect(loaf.length).toBeGreaterThan(curl.length);
    expect(loaf.headY).toBeGreaterThan(curl.headY);
  });

  it('wears a painted tabby coat, long fur and slit eyes, cheaply enough for a phone', () => {
    const model = buildCat();
    let triangles = 0, painted = 0;
    const eyes: number[] = [];
    model.group.traverse((o) => {
      const mesh = o as import('three').Mesh;
      if (o.name === 'cat-eye') eyes.push(o.children.length);
      if (!mesh.isMesh) return;
      const { index, attributes } = mesh.geometry;
      triangles += (index?.count ?? attributes.position.count) / 3;
      if (attributes.color) painted++;
    });
    expect(painted).toBeGreaterThan(10);
    expect(eyes).toEqual([4, 4]); // rim, iris, pupil, catchlight
    expect(triangles).toBeGreaterThan(5000);
    expect(triangles).toBeLessThan(70000);
  });

  it('wears a collar with a little bell and a flower under its chin', () => {
    const model = buildCat();
    model.update(createCat(), 1, 0.1, false);
    const bell = model.group.getObjectByName('cat-bell')!, eye = model.group.getObjectByName('cat-eye')!;
    model.group.updateMatrixWorld(true);
    expect(bell.matrixWorld.elements[13]).toBeLessThan(eye.matrixWorld.elements[13]);
    expect(bell.matrixWorld.elements[13]).toBeGreaterThan(model.group.position.y);
    expect(model.group.getObjectByName('cat-charm')).toBeTruthy();
  });

  it('takes its edge light from the season, well short of white', () => {
    const model = buildCat(), cat = createCat();
    const seen = (['noel', 'tet'] as const).map((theme) => {
      cat.theme = theme;
      model.update(cat, 1, 0.1, false);
      expect(Math.max(model.rim.r, model.rim.g, model.rim.b)).toBeLessThan(0.3);
      return model.rim.getHexString();
    });
    expect(seen[0]).not.toBe(seen[1]);
  });

  it('can be tapped in 3D, and shows a heart when it has been', () => {
    const model = buildCat(), cat = createCat();
    const heart = model.group.children.at(-2)!;
    model.update(cat, 1, 0.1, false);
    expect(heart.visible).toBe(false);
    cat.poke();
    model.update(cat, 1.1, 0.1, false);
    expect(heart.visible).toBe(true);
    expect(model.group.getObjectByName('cat-hit')).toBeTruthy();
  });

  it('stays quiet, without failing, when muted or without audio', () => {
    expect(catSays('meow')).toBe(false);
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('blocked'); } });
    expect(catSays('purr')).toBe(false);
    audioEngine.set({ muted: true });
    expect(catSays('meow')).toBe(false);
  });
});

describe('whether a prompt asks to change theme', () => {
  it.each([
    ['cây anh đào', undefined, 'tet'], ['hoa đào', undefined, 'tet'], ['lì xì may mắn', undefined, 'tet'], ['a cherry blossom tree', undefined, 'tet'],
    ['người tuyết', 'tet', 'noel'], ['giáng sinh ấm áp', 'tet', 'noel'],
    ['cây anh đào', 'tet', undefined], ['người tuyết', undefined, undefined], ['một cái cây thật xinh', 'tet', undefined],
  ] as const)('%s, from %s → %s', (prompt, current, asked) => expect(themeMismatch(prompt, current)).toBe(asked));
});
