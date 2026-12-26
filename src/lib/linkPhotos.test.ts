import { afterEach, describe, expect, it, vi } from 'vitest';
import { seedTree } from '../data/seed';
import type { Card, Tree } from '../types';
import { shrinkImage } from './media';
import { MAX_LINK_DATA, PREFERRED_LINK_DATA, decodeTree, encodeTree, fingerprint, mergeTrees, sanitizeTree, type Shrink } from './share';

/** A photo-like data URL: random bytes, so compressing the link cannot make it small. */
const photo = (bytes: number) => {
  const b = new Uint8Array(bytes);
  for (let i = 0; i < bytes; i += 65536) crypto.getRandomValues(b.subarray(i, i + 65536));
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return `data:image/jpeg;base64,${btoa(s)}`;
};
/** Stands in for the canvas: the smaller the side and quality, the smaller the file. */
const canvas: Shrink = async (_src, side, quality) => photo(Math.round((side * side * quality) / 16));
const broken: Shrink = async () => null;
const withPhotos = (...images: string[]): Tree => {
  const base = sanitizeTree(seedTree('vi'));
  return { ...base, cards: images.map((image, i): Card => ({ ...base.cards[1], id: `c${i}`, image, alt: undefined })) };
};
const roundTrip = async (tree: Tree, shrink: Shrink) => {
  const sent = await encodeTree(tree, shrink);
  expect(sent.data.length).toBeLessThanOrEqual(MAX_LINK_DATA);
  return { ...sent, back: await decodeTree(sent.data) };
};

afterEach(() => vi.unstubAllGlobals());

describe('photos in share links', () => {
  it('carries a small uploaded photo unchanged', async () => {
    const tree = withPhotos(photo(5_000));
    const { back, resized, droppedMedia } = await roundTrip(tree, broken);
    expect([back.cards[0].image, resized, droppedMedia]).toEqual([tree.cards[0].image, 0, 0]);
  });

  it('shrinks a large photo to a short link and leaves the sender tree alone', async () => {
    const original = photo(2_000_000);
    const tree = withPhotos(original);
    const { back, data, resized, droppedMedia } = await roundTrip(tree, canvas);
    expect([resized, droppedMedia]).toEqual([1, 0]);
    expect(data.length).toBeLessThanOrEqual(PREFERRED_LINK_DATA);
    expect(back.cards[0].image).toMatch(/^data:image\/jpeg;base64,/);
    expect(back.cards[0].imageOf).toBe(fingerprint(original));
    expect(tree.cards[0].image).toBe(original);
  });

  it('keeps every photo of a full tree when they fit at a lower quality', async () => {
    const { back, resized } = await roundTrip(withPhotos(...Array.from({ length: 9 }, () => photo(500_000))), canvas);
    expect([resized, back.cards.filter((c) => c.image).length]).toEqual([9, 9]);
  });

  it('leaves out only what cannot fit, and marks those cards', async () => {
    const small = photo(3_000);
    const { back, droppedMedia } = await roundTrip(withPhotos(photo(400_000), small), broken);
    expect(droppedMedia).toBe(1);
    expect([back.cards[0].image, back.cards[0].imageOmitted]).toEqual([undefined, true]);
    expect([back.cards[1].image, back.cards[1].imageOmitted]).toEqual([small, undefined]);
  });

  it('never sends an address that only works on the sender device', async () => {
    const tree = withPhotos('blob:https://example.com/1234', 'idb://photo/7', 'https://example.com/a.jpg');
    const { back, droppedMedia } = await roundTrip(tree, broken);
    expect(droppedMedia).toBe(2);
    expect(back.cards.map((c) => c.image)).toEqual([undefined, undefined, 'https://example.com/a.jpg']);
    expect(back.cards.map((c) => c.imageOmitted)).toEqual([true, true, undefined]);
    expect(JSON.stringify(back)).not.toMatch(/blob:|idb:/);
  });

  it('keeps the original when a shrunk or missing copy is merged back, but takes a new photo', async () => {
    const mine = withPhotos(photo(2_000_000), photo(300_000));
    const back = (await roundTrip(mine, canvas)).back;
    expect(mergeTrees(mine, back).cards.map((c) => c.image)).toEqual(mine.cards.map((c) => c.image));
    const lost = (await roundTrip(mine, broken)).back;
    expect(mergeTrees(mine, lost).cards.map((c) => [c.image, c.imageOmitted])).toEqual(mine.cards.map((c) => [c.image, undefined]));
    const other = { ...back, cards: [{ ...back.cards[0], image: 'https://example.com/new.jpg', imageOf: undefined }] };
    expect(mergeTrees(mine, other).cards[0].image).toBe('https://example.com/new.jpg');
  });
});

describe('shrinkImage', () => {
  const stubCanvas = (out: string) => {
    const made = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL: () => out };
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4000, height: 3000, close() {} }));
    vi.stubGlobal('document', { createElement: () => made });
    return made;
  };

  it('scales the longest side down and returns a JPEG', async () => {
    const made = stubCanvas('data:image/jpeg;base64,AAAA');
    expect(await shrinkImage(photo(1000), 800, 0.7)).toBe('data:image/jpeg;base64,AAAA');
    expect([made.width, made.height]).toEqual([800, 600]);
  });

  it('keeps the source when the copy is not smaller, and gives up on an unreadable file', async () => {
    const src = photo(10);
    stubCanvas(`data:image/jpeg;base64,${'A'.repeat(100)}`);
    expect(await shrinkImage(src, 800, 0.7)).toBe(src);
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('unknown format'); });
    expect(await shrinkImage(src, 800, 0.7)).toBeNull();
  });
});
