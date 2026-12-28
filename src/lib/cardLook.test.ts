// @vitest-environment jsdom
import { afterAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { seedTree } from '../data/seed';
import { addEnvironment, buildHanging, dispose } from '../three/build';

// jsdom has no 2D canvas; the glow texture only needs these calls
const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {},
} as unknown as CanvasRenderingContext2D);
afterAll(() => getContext.mockRestore());

describe('hanging cards in 3D', () => {
  const cards = seedTree('en').cards.slice(0, 2);
  const [first, second] = cards;
  const hanging = buildHanging('pine', cards, {}, false);
  afterAll(() => dispose(hanging.group));
  const look = (id: string) => {
    const node = hanging.group.children.find((x) => x.userData.cardId === id)!;
    const meshes: THREE.Mesh[] = [];
    node.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const body = meshes.map((m) => m.material as THREE.MeshStandardMaterial).find((m) => m.userData.color)!;
    const halo = node.children[0].children.find((o) => (o as THREE.Sprite).isSprite) as THREE.Sprite;
    const { r, g, b } = body.color;
    return { brightness: r + g + b, opacity: body.opacity, emissive: body.emissiveIntensity, halo: halo.material.opacity };
  };
  const update = (time: number, opened: string[], hoverId: string | null = null) =>
    hanging.update(time, { opened: new Set(opened), openMode: false, focusId: null, hoverId });

  it('dims an opened card and keeps an unopened one bright and glowing', () => {
    update(0, [first.id]);
    const [dim, lit] = [look(first.id), look(second.id)];
    expect(dim.opacity).toBeLessThan(lit.opacity);
    expect(dim.emissive).toBeLessThan(lit.emissive / 4);
    expect(dim.halo).toBeLessThan(lit.halo / 4);
  });

  it('pulses unopened cards only, even outside Open Cards mode', () => {
    update(0, [first.id]);
    const before = [look(first.id), look(second.id)];
    update(0.5, [first.id]);
    expect(look(first.id)).toEqual(before[0]);
    expect(look(second.id).emissive).not.toBeCloseTo(before[1].emissive);
  });

  it('lifts an opened card a little on hover, and restores full colour when progress is reset', () => {
    update(0, [first.id]);
    const dim = look(first.id);
    update(0, [first.id], first.id);
    expect(look(first.id).brightness).toBeGreaterThan(dim.brightness);
    update(0, []);
    expect(look(first.id).opacity).toBe(1);
    expect(look(first.id).brightness).toBeGreaterThan(dim.brightness * 2);
  });

  it('keeps an opened card clearly dimmed while the pointer or focus is on it', () => {
    update(0, []);
    const lit = look(first.id);
    update(0, [first.id]);
    const dim = look(first.id);
    update(0, [first.id], first.id);
    const held = look(first.id);
    expect(held.opacity).toBeGreaterThan(dim.opacity);
    expect(held.opacity).toBeLessThanOrEqual(0.75);
    expect(held.brightness).toBeLessThanOrEqual(lit.brightness * 0.55);
    expect(held.emissive).toBeLessThan(lit.emissive / 4);
    expect(held.halo).toBeLessThan(lit.halo / 4);
  });
});

describe('every card shape', () => {
  const base = seedTree('en').cards[0];
  const shapes = ['ornament', 'gift', 'star', 'envelope', 'polaroid'] as const;

  it.each(shapes)('dims all materials of an opened %s, and only its own', (shape) => {
    const pair = buildHanging('pine', [{ ...base, id: 'a', shape }, { ...base, id: 'b', shape }], {}, false);
    const materials = (i: number) => {
      const found = new Set<THREE.MeshStandardMaterial>();
      pair.group.children[i].traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.userData.color) found.add(m);
      });
      return [...found];
    };
    const values = (i: number) => materials(i).map((m) => ({ r: m.color.r, opacity: m.opacity, emissive: m.emissiveIntensity }));
    const view = { openMode: false, focusId: null, hoverId: null };
    pair.update(0, { ...view, opened: new Set() });
    const lit = values(0);
    const other = values(1);
    pair.update(0, { ...view, opened: new Set(['a']) });
    values(0).forEach((v, i) => {
      expect(v.opacity).toBeLessThan(lit[i].opacity);
      expect(v.r).toBeLessThan(lit[i].r);
      if (v.emissive !== undefined) expect(v.emissive).toBeLessThan(lit[i].emissive / 4);
    });
    expect(values(1)).toEqual(other);
    expect(materials(0).some((m) => materials(1).includes(m))).toBe(false);
    dispose(pair.group);
  });
});

describe('scene lights', () => {
  // cards hang anywhere on any silhouette: a light with a position would burn out the ones beside it
  it('lights the tree without point or spot lights, so a read card cannot be burnt out', () => {
    const scene = new THREE.Scene();
    addEnvironment(scene);
    expect(scene.children.length).toBeGreaterThan(0);
    expect(scene.children.filter((o) => o instanceof THREE.PointLight || o instanceof THREE.SpotLight)).toEqual([]);
  });
});

describe('hanging cards at Tết', () => {
  const base = seedTree('en').cards[0];
  const shapes = ['ornament', 'gift', 'star', 'envelope', 'polaroid'] as const;
  const cards = shapes.map((shape) => ({ ...base, id: shape, shape }));
  const hung = (occasion?: 'tet' | 'newyear') => {
    const hanging = buildHanging('blossom_tet', cards, {}, false, occasion);
    const out = hanging.group.children.map((x) => x.userData.hang);
    dispose(hanging.group);
    return out;
  };

  it('are mini lì xì and thẻ lộc, never gift boxes or baubles', () => {
    expect(hung('tet')).toEqual(['tag', 'lixi', 'tag', 'lixi', 'tag']);
  });

  it('keep their own shapes on every other tree', () => {
    expect(hung()).toEqual([...shapes]);
    expect(hung('newyear')).toEqual([...shapes]);
  });

  it('dim when opened and glow far less than at Noel', () => {
    const halo = (occasion: 'tet' | undefined, opened: boolean) => {
      const hanging = buildHanging('pine', [base], {}, false, occasion);
      hanging.update(0, { opened: new Set(opened ? [base.id] : []), openMode: false, focusId: null, hoverId: null });
      let found = 0;
      hanging.group.traverse((o) => { if ((o as THREE.Sprite).isSprite) found = (o as THREE.Sprite).material.opacity; });
      dispose(hanging.group);
      return found;
    };
    expect(halo('tet', false)).toBeLessThan(halo(undefined, false) / 2);
    expect(halo('tet', true)).toBeLessThan(halo('tet', false) / 4);
  });
});
