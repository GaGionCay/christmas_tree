import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTree } from '../data/seed';
import { treeStorage } from '../services/treeStorageService';
import type { Tree } from '../types';
import { concealPhotos, copyToMine, giftShell, keepInLibrary, parseShareInput, partnerLabel, place, progressKey, unopenedCount, type Workspace } from './workspace';

const store = new Map<string, string>();
beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const tree = (patch: Partial<Tree> = {}): Tree => ({ ...seedTree('vi'), ...patch });
const start = (): Workspace => ({ tab: 'mine', mine: { tree: tree({ id: 'my', title: 'Mine' }) }, partner: null });
const gift = tree({ id: 'gift', title: 'Gift', fromName: 'Em bé', forName: 'Anh' });

describe('tabs and role separation', () => {
  it('opens a gift in the partner tab without touching My Tree, and back', () => {
    const ws = start();
    const received = place(ws, gift, 'received');
    expect([received.tab, received.partner?.tree.title]).toEqual(['received', 'Gift']);
    expect(received.mine).toBe(ws.mine);
    const back = place(received, tree({ id: 'new' }), 'mine');
    expect([back.tab, back.mine.tree.id]).toEqual(['mine', 'new']);
    expect(back.partner).toBe(received.partner);
  });

  it('keeps the two drafts apart', async () => {
    await treeStorage.saveDraft(tree({ title: 'A' }), 'mine');
    await treeStorage.saveDraft(tree({ title: 'B' }), 'received');
    expect((await treeStorage.loadDraft('mine'))!.tree.title).toBe('A');
    expect((await treeStorage.loadDraft('received'))!.tree.title).toBe('B');
  });

  it('keeps one library entry per space when the same tree is in both', async () => {
    await treeStorage.save(tree({ id: 'same', title: 'My version' }), 'mine');
    await keepInLibrary(null, tree({ id: 'same', title: 'Received version' }), 'received', '(old)');
    expect((await treeStorage.get('same', 'mine'))!.tree.title).toBe('My version');
    expect((await treeStorage.get('same', 'received'))!.tree.title).toBe('Received version');
    await treeStorage.remove('same', 'received');
    expect(await treeStorage.get('same', 'mine')).not.toBeNull();
    expect((await treeStorage.list()).filter((m) => m.id === 'same').map((m) => m.role)).toEqual(['mine']);
  });

  it('keeps the replaced gift, and the old version of an updated one', async () => {
    const first = tree({ id: 'g1', title: 'First' });
    await keepInLibrary(null, first, 'received', '(old)');
    await keepInLibrary({ tree: first }, tree({ id: 'g1', title: 'Updated' }), 'received', '(old)');
    const titles = (await treeStorage.list()).filter((m) => m.role === 'received').map((m) => m.title);
    expect(titles).toContain('Updated');
    expect(titles).toContain('First (old)');
  });
});

describe('unopened badge', () => {
  it('counts the cards of the gift that were not opened in the partner tab', () => {
    const ids = gift.cards.map((c) => c.id);
    expect(unopenedCount(gift)).toBe(9);
    expect(unopenedCount(gift, { opened: ids.slice(0, 4) })).toBe(5);
    expect(unopenedCount(gift, { opened: [...ids, 'gone'] })).toBe(0);
    expect(progressKey('received', 'x')).not.toBe(progressKey('mine', 'x'));
  });
  it('labels the tab with the sender name once a gift is there', () => {
    const en = (a: string) => a;
    expect(partnerLabel(undefined, en)).toBe('Received Tree');
    expect(partnerLabel(gift, en)).toBe("Em bé's Tree");
    expect(partnerLabel(gift, (_, vi) => vi)).toBe('Cây của Em bé');
  });
});

describe('surprise', () => {
  it('keeps polaroid photos off the tree until opened', () => {
    const t = tree();
    t.cards[0] = { ...t.cards[0], shape: 'polaroid' };
    expect(concealPhotos(t, []).cards[0].image).toBeUndefined();
    expect(concealPhotos(t, [t.cards[0].id])).toBe(t);
    expect(t.cards[0].image).toBeTruthy();
  });
});

describe('gift-back', () => {
  it('moves to My Tree with names swapped and no sender cards, keeping the gift and the old tree', async () => {
    const received = place(start(), gift, 'received');
    const shell = giftShell(received.partner!.tree, 'vi');
    await keepInLibrary(received.mine, shell, 'mine', '(old)');
    const after = place(received, shell, 'mine');
    expect(after.tab).toBe('mine');
    expect([shell.fromName, shell.forName, shell.cards.length]).toEqual(['Anh', 'Em bé', 0]);
    expect(after.partner).toBe(received.partner);
    expect((await treeStorage.get('my', 'mine'))!.tree.title).toBe('Mine');
  });
  it('copies a collaborative gift into My Tree as a separate tree', () => {
    const copy = copyToMine(gift);
    expect(copy.id).not.toBe(gift.id);
    expect([copy.fromName, copy.forName, copy.cards.length]).toEqual(['Anh', 'Em bé', 9]);
  });
});

describe('pasted links', () => {
  it('reads full links, fragments and bare codes', () => {
    expect(parseShareInput(' https://x.test/app/#tree=abc_-1 ')).toEqual({ kind: 'tree', data: 'abc_-1' });
    expect(parseShareInput('#share=Z9')).toEqual({ kind: 'share', data: 'Z9' });
    expect(parseShareInput('abc123')).toEqual({ kind: 'tree', data: 'abc123' });
    expect(parseShareInput('https://x.test/')).toBeNull();
  });
});
