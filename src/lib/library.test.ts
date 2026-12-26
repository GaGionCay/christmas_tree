import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTree } from '../data/seed';
import { TEMPLATES, applyTemplate, emptyTree, giftBackTree, newTreeFrom } from '../data/templates';
import { restAdapter, treeStorage } from '../services/treeStorageService';
import type { Tree } from '../types';
import { pointOnTree } from './layout';
import { decodeTree, encodeTree, sanitizeTree } from './share';

const store = new Map<string, string>();
beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

describe('schema migration', () => {
  it('upgrades a version 1 tree without changing what it showed or allowed', () => {
    const v1 = { version: 1, style: 'wood', cards: [{ id: 'a', category: 'voucher', shape: 'gift', title: 'T' }] };
    const out = sanitizeTree(v1);
    expect([out.version, out.style, out.decor, out.editMode]).toEqual([2, 'wood', ['baubles'], 'collaborative']);
  });
  it('rejects a newer schema and cleans invite fields', () => {
    expect(() => sanitizeTree({ version: 3, cards: [] })).toThrow(/newer/);
    const out = sanitizeTree({ version: 2, decor: ['gifts', 'bombs'], cards: [{ category: 'invite', invite: { slots: ['a', 5, ''], location: 'Tiny' } }] });
    expect(out.decor).toEqual(['gifts']);
    expect(out.cards[0].invite).toEqual({ time: '', location: 'Tiny', slots: ['a'] });
  });
});

describe('templates and gift-back', () => {
  it('changes the look and either keeps or replaces cards', () => {
    const tree = seedTree('vi');
    const trip = TEMPLATES.find((t) => t.id === 'trip')!;
    const kept = applyTemplate(tree, trip, false, 'vi');
    expect([kept.style, kept.lights, kept.topper]).toEqual(['wood', 'amber', 'star']);
    expect(kept.cards).toBe(tree.cards); // untouched, shapes included
    expect(kept.decor).toEqual(tree.decor);
    const replaced = applyTemplate(tree, trip, true, 'vi');
    expect(replaced.cards.every((c) => c.placeholder)).toBe(true);
  });
  it('creates a fresh tree for the same two people', () => {
    const current: Tree = { ...seedTree('vi'), finaleMessage: 'old', colors: { foliage: '#000000' } };
    const trip = TEMPLATES.find((t) => t.id === 'trip')!;
    const next = newTreeFrom(current, trip, 'vi');
    expect(next.id).not.toBe(current.id);
    expect([next.fromName, next.forName, next.finaleMessage, next.colors, next.style]).toEqual([current.fromName, current.forName, '', undefined, 'wood']);
    expect(next.cards).toHaveLength(trip.starters.length);
    expect(next.cards.every((c) => c.placeholder)).toBe(true);
  });
  it('every template is a valid tree whose starters do not overlap', () => {
    for (const tpl of TEMPLATES) {
      const tree = applyTemplate(emptyTree('en'), tpl, true, 'en');
      expect(sanitizeTree(tree).cards).toHaveLength(tpl.starters.length);
      const pts = tree.cards.map((c) => pointOnTree(tree.style, c.pos));
      pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeGreaterThan(0.4)));
    }
  });
  it('swaps names and carries none of the sender cards', () => {
    const received: Tree = seedTree('vi');
    const back = giftBackTree(received, 'vi', 'datenight');
    expect([back.fromName, back.forName]).toEqual(['Em bé', 'Anh']);
    expect(back.id).not.toBe(received.id);
    expect(back.cards.every((c) => c.placeholder && c.from === 'Em bé')).toBe(true);
    expect(back.cards.some((c) => c.category === 'invite')).toBe(true);
  });
});

describe('saved trees library', () => {
  it('stores full media in IndexedDB and lists from the index, newest first', async () => {
    const big = `data:audio/webm;base64,${'A'.repeat(8_000_000)}`;
    const a = seedTree('vi');
    a.cards[1].audio = big;
    await treeStorage.save(a, 'mine');
    await new Promise((r) => setTimeout(r, 5));
    const b = { ...seedTree('en'), title: 'Second' };
    await treeStorage.save(b, 'received');
    expect((await treeStorage.list()).map((m) => [m.title, m.role])).toEqual([['Second', 'received'], [a.title, 'mine']]);
    expect((await treeStorage.get(a.id))!.tree.cards[1].audio).toBe(big);
    expect(store.get('merryconnect.v2.index')!.length).toBeLessThan(2000);
    store.clear();
    expect(await treeStorage.list()).toHaveLength(2); // index rebuilt from IndexedDB
    await treeStorage.remove(a.id, 'mine');
    expect(await treeStorage.get(a.id)).toBeNull();
  });
  it('keeps the older version when an import differs, and not when it is identical', async () => {
    const mine = seedTree('vi');
    await treeStorage.save(mine, 'mine');
    const count = async () => (await treeStorage.list()).length;
    const n = await count();
    await treeStorage.importTree(mine, 'mine', '(old)');
    expect(await count()).toBe(n);
    await treeStorage.importTree({ ...mine, title: 'Theirs' }, 'mine', '(old)');
    expect(await count()).toBe(n + 1);
    expect((await treeStorage.get(mine.id))!.tree.title).toBe('Theirs');
  });
  it('keeps the draft with its role', async () => {
    const tree = seedTree('vi');
    await treeStorage.saveDraft(tree, 'received');
    expect(await treeStorage.loadDraft('received')).toMatchObject({ role: 'received', tree: { id: tree.id } });
  });
  it('speaks the REST contract', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{"cards":[]}'));
    vi.stubGlobal('fetch', fetchMock);
    const api = restAdapter('https://cloud.example/api/', 'k');
    await api.put('abc', seedTree('en'));
    expect(fetchMock.mock.calls[0][0]).toBe('https://cloud.example/api/trees/abc');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT', headers: { Authorization: 'Bearer k' } });
    await expect(api.get('abc')).resolves.toEqual({ cards: [] });
  });
});

describe('links', () => {
  it('carries invites, decor and permissions', async () => {
    const tree = { ...applyTemplate(emptyTree('en'), TEMPLATES[3], true, 'en'), editMode: 'view' as const };
    const back = await decodeTree((await encodeTree(tree)).data);
    expect([back.editMode, back.decor, back.cards[0].invite?.slots.length]).toEqual(['view', ['baubles', 'ribbons'], 2]);
  });
});

describe('Christmas and love presets', () => {
  const added = ['firstxmas', 'cabin', 'longdistance', 'starlight', 'dalat', 'beach', 'gratitude'];

  it('offers each new preset with starter cards in both languages', () => {
    for (const id of added) {
      const tpl = TEMPLATES.find((t) => t.id === id)!;
      expect(tpl.starters.length).toBeGreaterThanOrEqual(3);
      for (const [en, vi] of [tpl.name, tpl.blurb, ...tpl.starters.flatMap((s) => [s.title, s.message, ...(s.slots ?? [])])]) {
        expect(en && vi).toBeTruthy();
      }
    }
  });
  it('applies its own styling, lights and topper, and survives a share link', async () => {
    for (const tpl of TEMPLATES) {
      const tree = applyTemplate(seedTree('en'), tpl, true, 'en');
      const back = await decodeTree((await encodeTree(tree)).data);
      expect([back.style, back.palette, back.lights, back.topper, [...back.decor].sort()]).toEqual(
        [tpl.look.style, tpl.look.palette, tpl.look.lights, tpl.look.topper, [...tpl.look.decor].sort()]);
      expect(back.cards.map((c) => c.title)).toEqual(tpl.starters.map((s) => s.title[0]));
    }
  });
  it('gives every preset a look of its own', () => {
    const looks = TEMPLATES.map(({ look }) => [look.style, look.palette, look.lights, look.topper].join());
    expect(new Set(looks).size).toBe(TEMPLATES.length);
  });
});
