import { describe, expect, it } from 'vitest';
import { seedTree, upgradeSample } from '../data/seed';
import { freeSpot, pointOnTree } from './layout';
import { BUNDLED_PHOTOS } from './photos';
import { decodeTree, encodeTree, mergeTrees, safeMedia, sanitizeTree } from './share';

describe('sharing', () => {
  it('round-trips a tree through a link and drops uploaded media only', async () => {
    const tree = seedTree('vi');
    tree.cards[0].image = 'https://example.com/a.jpg';
    tree.cards[1].image = 'data:image/jpeg;base64,AAAA';
    const { data, droppedMedia } = await encodeTree(tree);
    const back = await decodeTree(data);
    expect(droppedMedia).toBe(1); // the uploaded (data:) photo
    expect(back.cards.map((c) => c.title)).toEqual(tree.cards.map((c) => c.title));
    expect(back.cards[0].image).toBe('https://example.com/a.jpg');
    expect(back.cards[1].image).toBeUndefined();
  });
  it('rejects junk and unsafe values', () => {
    expect(() => sanitizeTree({ hello: 1 })).toThrow();
    expect(safeMedia('javascript:alert(1)', 'image')).toBeUndefined();
    expect(safeMedia('data:text/html,x', 'image')).toBeUndefined();
    const t = sanitizeTree({ cards: [{ id: 'a' }, { id: 'a' }], style: 'palm', notify: { webhookUrl: 'https://hooks.example/x' } });
    expect(t.style).toBe('pine');
    expect(t).not.toHaveProperty('notify'); // older files may still carry a webhook
    expect(t.cards[0].id).not.toBe(t.cards[1].id);
  });
  it('merges a partner tree without losing local photos', () => {
    const mine = seedTree('en');
    const theirs = { ...mine, cards: [{ ...mine.cards[0], title: 'Edited', image: undefined }, { ...mine.cards[2], id: 'new' }] };
    const out = mergeTrees(mine, theirs);
    expect(out.cards).toHaveLength(mine.cards.length + 1);
    expect(out.cards[0].title).toBe('Edited');
    expect(out.cards[0].image).toBe(mine.cards[0].image);
  });
});

describe('layout', () => {
  it('places new cards within the tree', () => {
    const p = freeSpot('pine', seedTree('en').cards.map((c) => c.pos));
    expect(p.h).toBeGreaterThan(0);
    expect(p.h).toBeLessThan(0.86);
  });
});

describe('sample cards', () => {
  const tree = seedTree('vi');

  it('has 3 memories and 6 wishes', () => {
    const count = (k: string) => tree.cards.filter((c) => c.category === k).length;
    expect([tree.cards.length, count('memory'), count('wish')]).toEqual([9, 3, 6]);
  });
  it('hangs them apart from each other in every tree style', () => {
    for (const style of ['pine', 'frosted', 'wood'] as const) {
      const pts = tree.cards.map((c) => pointOnTree(style, c.pos));
      const gaps = pts.flatMap((p, i) => pts.slice(i + 1).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
      expect(Math.min(...gaps)).toBeGreaterThan(0.55);
    }
  });
  it('keeps the bundled photo through reload and share link', async () => {
    expect(BUNDLED_PHOTOS['bundled:da-nang']).toMatch(/LH.*\.jpg/);
    expect(sanitizeTree(JSON.parse(JSON.stringify(tree))).cards[0].image).toBe('bundled:da-nang');
    expect((await decodeTree((await encodeTree(tree)).data)).cards[0].image).toBe('bundled:da-nang');
  });
  it('replaces an untouched old sample but never an edited tree', () => {
    const old = { ...tree, title: 'Our Christmas Tree', fromName: 'Clara', cards: [{ ...tree.cards[0], id: 'm1' }] };
    const up = upgradeSample(old, 'vi');
    expect([up.cards.length, up.fromName, up.title]).toEqual([9, 'Anh', 'Cây Noel của tụi mình']);
    const edited = { ...old, cards: [{ ...old.cards[0], alt: undefined }] };
    expect(upgradeSample(edited, 'vi')).toBe(edited);
  });
});
