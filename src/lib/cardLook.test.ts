// @vitest-environment jsdom
import { afterAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { seedTree } from '../data/seed';
import { buildHanging, dispose } from '../three/build';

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
});
