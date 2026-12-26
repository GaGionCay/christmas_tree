// Trees saved while cards could still hold a voice note.
import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { seedTree } from '../data/seed';
import { treeStorage } from '../services/treeStorageService';
import type { Tree } from '../types';
import { decodeTree, encodeTree, mergeTrees, sanitizeTree } from './share';

const local = new Map<string, string>();
beforeAll(() => vi.stubGlobal('localStorage', {
  getItem: (k: string) => local.get(k) ?? null,
  setItem: (k: string, v: string) => void local.set(k, v),
  removeItem: (k: string) => void local.delete(k),
}));

const voice = { audio: 'data:audio/webm;base64,AAAA', audios: ['https://example.com/a.mp3'], durationSec: 4.2, audioOmitted: true };
const legacy = () => {
  const tree = seedTree('vi');
  return { ...tree, cards: tree.cards.map((c) => ({ ...c, ...voice })) } as Tree;
};
const clean = () => sanitizeTree(seedTree('vi'));
/** The same tree apart from its random id. */
const expectStripped = (tree: Tree) => expect({ ...tree, id: '' }).toEqual({ ...clean(), id: '' });

/** A link as the old app made it: the whole tree, voice fields included. */
const oldLink = async (tree: Tree) => {
  const stream = new Blob([JSON.stringify(tree)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('legacy voice-note data', () => {
  it('is stripped from a JSON file, keeping everything else', () => {
    expectStripped(sanitizeTree(JSON.parse(JSON.stringify(legacy()))));
  });

  it('is stripped from an old share link', async () => {
    expectStripped(await decodeTree(await oldLink(legacy())));
  });

  it('is stripped from saved trees and drafts in IndexedDB', async () => {
    const tree = legacy();
    await treeStorage.save(tree, 'mine');
    await treeStorage.saveDraft(tree, 'received');
    expectStripped((await treeStorage.get(tree.id))!.tree);
    expectStripped((await treeStorage.loadDraft('received'))!.tree);
  });

  it('is stripped from a draft in localStorage', async () => {
    vi.stubGlobal('indexedDB', undefined);
    local.set('merryconnect.v2.draft', JSON.stringify({ tree: legacy(), role: 'mine' }));
    expectStripped((await treeStorage.loadDraft('mine'))!.tree);
    vi.unstubAllGlobals();
  });
});

describe('share links', () => {
  it('round-trips title, message, custom type and photo', async () => {
    const base = clean();
    const tree: Tree = {
      ...base,
      cardTypes: [{ id: 't1', name: 'Bí mật', icon: '🤫', color: '#123456' }],
      cards: [{ ...base.cards[0], category: 't1', title: 'T', message: 'M', image: 'https://example.com/a.jpg' }],
    };
    const { data, droppedMedia } = await encodeTree(tree);
    expect(droppedMedia).toBe(0);
    expect(await decodeTree(data)).toEqual(sanitizeTree(tree));
  });

  it('leaves out an uploaded photo, and merging keeps the local one', async () => {
    const mine = clean();
    mine.cards[0].image = 'data:image/png;base64,AAAA';
    const { data, droppedMedia } = await encodeTree(mine);
    const back = await decodeTree(data);
    expect([droppedMedia, back.cards[0].image]).toEqual([1, undefined]);
    expect(mergeTrees(mine, back).cards[0].image).toBe(mine.cards[0].image);
  });
});
