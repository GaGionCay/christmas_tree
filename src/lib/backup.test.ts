import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTree } from '../data/seed';
import { treeStorage, type TreeRecord } from '../services/treeStorageService';
import type { Tree } from '../types';
import { BackupError, backupSize, createBackup, parseBackup, planRestore, type AllProgress } from './backup';
import { blankSlot, type Workspace } from './workspace';

const store = new Map<string, string>();
beforeEach(async () => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  await treeStorage.writeAll([], empty(), true);
});

const tree = (id: string, title = id): Tree => ({ ...seedTree('en'), id, title });
const record = (id: string, role: 'mine' | 'received' = 'mine', title = id): TreeRecord =>
  ({ tree: tree(id, title), role, savedAt: '2026-12-01T00:00:00.000Z' });
const empty = (): Workspace => ({ tab: 'mine', mine: blankSlot('en'), partner: null });
const none = () => ({ library: [], workspace: empty(), progress: {} });
const titles = async () => (await treeStorage.list()).map((m) => `${m.role}:${m.title}`).sort();
const codeOf = (text: string) => {
  try { parseBackup(text); return 'accepted'; }
  catch (e) { return (e as BackupError).code; }
};

describe('backup file', () => {
  it('round-trips trees, unsaved drafts, progress and embedded photos', () => {
    const photo = `data:image/jpeg;base64,${'A'.repeat(1000)}`;
    const a = record('a');
    a.tree.cards[0].image = photo;
    const progress: AllProgress = { 'in:g': { opened: ['x'], rsvp: { x: { status: 'accepted', at: 'now', slot: '7pm' } } } };
    const ws: Workspace = { tab: 'mine', mine: { tree: tree('draft') }, partner: { tree: tree('g') } };
    const back = parseBackup(JSON.stringify(createBackup([a, record('g', 'received')], ws, progress)));
    expect(back.trees.map((r) => [r.tree.id, r.role])).toEqual([['a', 'mine'], ['g', 'received']]);
    expect(back.trees[0].tree.cards[0].image).toBe(photo);
    expect([back.drafts.mine?.tree.id, back.drafts.received?.tree.id]).toEqual(['draft', 'g']);
    expect(back.progress).toEqual(progress);
    expect(backupSize(back)).toBe(3);
  });

  it('holds only tree data: no settings, keys or untouched placeholders', () => {
    store.set('merryconnect.v2.lang', '"vi"');
    const out = createBackup([], empty(), {});
    expect(Object.keys(out).sort()).toEqual(['app', 'drafts', 'exportedAt', 'kind', 'progress', 'trees', 'version']);
    expect(out.drafts).toEqual({});
    const extra = { ...record('a'), tree: { ...tree('a'), apiKey: 'secret' } };
    expect(JSON.stringify(parseBackup(JSON.stringify(createBackup([extra], empty(), {}))))).not.toContain('secret');
  });

  it('accepts a single-tree file with legacy and removed fields', () => {
    const legacy = { version: 1, id: 'old', title: 'Old', cards: [{ id: 'c', category: 'voucher', title: 'T', voice: 'data:audio/webm;base64,AAAA' }] };
    const back = parseBackup(JSON.stringify(legacy));
    expect(back.trees).toHaveLength(1);
    expect(back.trees[0].role).toBe('mine');
    expect(back.trees[0].tree.cards[0].category).toBe('wish');
    expect(back.trees[0].tree.cards[0]).not.toHaveProperty('voice');
  });

  it('rejects anything damaged, foreign or newer, as a whole', () => {
    const good = createBackup([record('a')], empty(), {});
    expect(codeOf('{"trees": [')).toBe('json');
    expect(codeOf('[]')).toBe('not-backup');
    expect(codeOf('{"hello":1}')).toBe('not-backup');
    expect(codeOf(JSON.stringify({ ...good, app: 'other' }))).toBe('not-backup');
    expect(codeOf(JSON.stringify({ ...good, version: 2 }))).toBe('newer');
    expect(codeOf(JSON.stringify({ ...good, trees: [...good.trees, { role: 'mine', tree: { title: 'no cards' } }] }))).toBe('tree');
    expect(codeOf(JSON.stringify({ ...good, drafts: { mine: 'broken' } }))).toBe('tree');
    expect(codeOf(JSON.stringify({ ...good, trees: [{ tree: { version: 3, cards: [] } }] }))).toBe('newer');
  });
});

describe('restore', () => {
  const file = (trees: TreeRecord[], progress: AllProgress = {}) => parseBackup(JSON.stringify(createBackup(trees, empty(), progress)));

  it('merges without changing what exists, and a second import adds nothing', () => {
    const library = [record('a', 'mine', 'Current')];
    const progress: AllProgress = { a: { opened: ['1'], rsvp: {} } };
    const backup = file([record('a', 'mine', 'Older'), record('b')], { a: { opened: ['2'], rsvp: {} } });
    const plan = planRestore(backup, 'merge', { library, workspace: empty(), progress }, 'en');
    expect([plan.added, plan.copied]).toEqual([1, 1]);
    expect(plan.trees.map((r) => r.tree.title).sort()).toEqual(['Older (backup)', 'b']);
    expect(plan.trees.every((r) => r.tree.id !== 'a')).toBe(true);
    expect(plan.progress.a.opened).toEqual(['1']);
    const copy = plan.trees.find((r) => r.tree.title === 'Older (backup)')!;
    expect(plan.progress[copy.tree.id].opened).toEqual(['2']);

    const again = planRestore(backup, 'merge', { library: [...library, ...plan.trees], workspace: plan.workspace, progress: plan.progress }, 'en');
    expect([again.added, again.copied, again.trees.length]).toEqual([0, 0, 0]);
  });

  it('never merges over the tree on screen, even one not saved yet', () => {
    const workspace: Workspace = { tab: 'mine', mine: { tree: tree('a', 'On screen') }, partner: null };
    const plan = planRestore(file([record('a', 'mine', 'Older')]), 'merge', { library: [], workspace, progress: {} }, 'en');
    expect(plan.workspace.mine.tree.title).toBe('On screen');
    expect(plan.trees[0].tree.id).not.toBe('a');
  });

  it('fills empty spaces, keeping a gift apart from my own tree with the same id', () => {
    const plan = planRestore(file([record('a'), record('a', 'received', 'Gift')]), 'merge', none(), 'en');
    expect([plan.workspace.mine.tree.title, plan.workspace.partner?.tree.title]).toEqual(['a', 'Gift']);
    expect(plan.added).toBe(2);
  });

  it('replaces the stored trees, drafts and index', async () => {
    await treeStorage.save(tree('gone'), 'mine');
    await treeStorage.saveDraft(tree('gone'), 'received');
    const plan = planRestore(file([record('a'), record('g', 'received')]), 'replace', none(), 'en');
    await treeStorage.writeAll(plan.trees, plan.workspace, true);
    expect(await titles()).toEqual(['mine:a', 'received:g']);
    expect(await treeStorage.get('gone')).toBeNull();
    expect((await treeStorage.loadDraft('mine'))?.tree.id).toBe('a');
    expect((await treeStorage.loadDraft('received'))?.tree.id).toBe('g');
  });

  it('changes nothing when the write fails partway', async () => {
    await treeStorage.save(tree('kept'), 'mine');
    const bad = { ...record('b'), tree: { ...tree('b'), oops: () => 0 } } as TreeRecord;
    await expect(treeStorage.writeAll([record('a'), bad], empty(), true)).rejects.toBeTruthy();
    expect(await titles()).toEqual(['mine:kept']);
    expect(await treeStorage.get('kept')).not.toBeNull();
    expect(await treeStorage.get('a')).toBeNull();
  });
});
