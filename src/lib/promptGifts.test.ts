// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyTemplate } from '../data/templates';
import { buildScenery, dispose } from '../three/build';
import { buildBackdrop } from '../three/backdrop';
import { lanternLife } from '../three/scenery';
import type { Tree } from '../types';
import { sanitizeGeneratedTemplate, toTemplate } from './generatedTemplate';
import { boxNumber, giftAt, isLixi, slotsOf } from './gifts';
import { tetHang } from './hanging';
import { resolveOccasion } from './occasion';
import { sanitizeTree } from './share';

const PROMPT = 'tạo cho tôi 1 người tuyết có 1 hộp quà treo ở trên và 1 hộp quà để ở dưới đất. hộp quà ở trên khi mở ra sẽ ra thiệp chúc tình yêu và hộp quà ở dưới sẽ mở ra hình trái tim';
const tetTree: Tree = { version: 2, id: 't', title: 'x', forName: '', fromName: '', archetype: 'classic_pine', style: 'pine', palette: 'classic', lights: 'warm', topper: 'star', decor: ['baubles', 'gifts'], occasion: 'tet', cards: [], editMode: 'view', cardTypes: [], finaleMessage: '' };

/** A model that got everything wrong: Tết, red envelopes, a crowd of boxes. */
const wrong = {
  occasion: 'tet', archetype: 'snowman',
  starterCards: [{ shape: 'envelope', title: 'Lì xì', message: 'Phát tài', category: 'wish' }],
  giftBoxes: Array.from({ length: 6 }, () => ({ surpriseType: 'lucky' })),
};

const applied = (input: unknown, prompt: string) =>
  applyTemplate(tetTree, toTemplate(sanitizeGeneratedTemplate(input, 'vi', prompt), 'vi'), true, 'vi');

describe('the theme a prompt implies', () => {
  it.each([
    ['một người tuyết', 'noel'], ['a snowman', 'noel'], ['Santa and a pine tree', 'noel'], ['cây thông xanh', 'noel'], ['nguoi tuyet de thuong', 'noel'],
    ['cành hoa đào', 'tet'], ['cherry blossom', 'tet'], ['bánh chưng xanh', 'tet'],
    ['người tuyết đón Tết', 'tet'], ['a snowman for Lunar New Year', 'tet'], ['cây mai cho Noel', 'noel'],
  ])('%s → %s', (prompt, occasion) => expect(resolveOccasion(undefined, prompt)).toBe(occasion));

  it('outweighs a mistaken model, and keeps quiet when nothing is implied', () => {
    expect(resolveOccasion('tet', 'một người tuyết')).toBe('noel');
    expect(resolveOccasion(undefined, 'một cái cây thật xinh')).toBeUndefined();
  });
});

describe('gift boxes where the prompt puts them', () => {
  const tree = applied(wrong, PROMPT);

  it('leaves Tết for Noel', () => {
    expect(tree.occasion).toBeUndefined();
    expect(isLixi(tree)).toBe(false);
  });

  it('hangs one box holding a love card', () => {
    expect(tree.cards).toHaveLength(1);
    expect(tree.cards[0].shape).toBe('gift');
    expect(tree.cards[0].message).toMatch(/tình yêu/);
  });

  it('stands one box with a heart under the tree, off to the side', () => {
    expect(slotsOf(tree)).toEqual([4]);
    expect(boxNumber(tree, 4)).toBe(1);
    expect(giftAt(tree, 4).surprise).toBe('heart');
  });

  it.each(['snowman', 'pine'] as const)('can tap that box and no other (%s)', (shape) => {
    const scenery = buildScenery(shape, ['#f00'], tree.decor, undefined, [], false, { lixi: false, slots: tree.giftSlots });
    const tapped = new Set<number>();
    scenery.gifts.group.traverse((o) => { if (o.userData.giftSlot !== undefined) tapped.add(o.userData.giftSlot as number); });
    expect([...tapped]).toEqual([4]);
    dispose(scenery.group);
    dispose(scenery.gifts.group);
  });

  it('survives saving and sharing', () => {
    expect(sanitizeTree(JSON.parse(JSON.stringify(tree)))).toMatchObject({ giftSlots: [4] });
  });

  it('works when the model got it right too', () => {
    const right = applied({ cards: [{ typeId: 'wish', shape: 'gift', title: 'Yêu', message: 'Chúc tình yêu bền lâu' }], giftBoxes: [{ surpriseType: 'heart' }] }, PROMPT);
    expect(right.cards.map((c) => [c.shape, c.title])).toEqual([['gift', 'Yêu']]);
    expect([slotsOf(right), giftAt(right, 4).surprise]).toEqual([[4], 'heart']);
  });

  it('stays wrapped at Tết when a gift box is what was asked for', () => {
    const t = applied(wrong, 'cây mai, 2 hộp quà dưới đất, 1 hộp quà treo trên cây');
    expect(t.occasion).toBe('tet');
    expect([isLixi(t), slotsOf(t).length, tetHang(t.cards[0].shape, t.occasion, t.boxes)]).toEqual([false, 2, undefined]);
  });

  it('keeps lì xì when those are asked for', () => {
    expect(isLixi(applied(wrong, 'cây mai có lì xì'))).toBe(true);
  });

  it('puts no box under the tree when all of them hang', () => {
    expect(applied(wrong, 'a snowman with 2 gift boxes hung on it').decor).not.toContain('gifts');
  });
});

describe('a sky lantern from start to start', () => {
  it('cannot be seen where it jumps back, and is solid on the way', () => {
    expect([lanternLife(0).alpha, lanternLife(0.999).alpha]).toEqual([0, 0]);
    expect(lanternLife(0.5)).toEqual({ alpha: 1, scale: 1, drift: 0 });
  });

  it.each([undefined, 'tet', 'newyear'] as const)('fades each one by the clock alone (%s)', (occasion) => {
    const scene = buildBackdrop(occasion);
    const lanterns = scene.group.getObjectByName('sky-lanterns') as THREE.InstancedMesh;
    const fade = () => Array.from(lanterns.geometry.attributes.fade.array);
    // at rest, as when nothing moves, every one shows
    expect(Math.min(...fade())).toBe(1);
    scene.update(100_000.5); // back from a tab left alone
    const later = fade();
    scene.update(3);
    scene.update(100_000.5);
    expect(fade()).toEqual(later);
    expect(later.every((a) => a >= 0 && a <= 1)).toBe(true);
    scene.dispose();
  });
});
