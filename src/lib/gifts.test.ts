import 'fake-indexeddb/auto';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { sameTree } from '../services/treeStorageService';
import { buildScenery } from '../three/build';
import { createBackup, parseBackup, planRestore } from './backup';
import { ARCHETYPE_IDS } from './archetypes';
import { GIFT_SLOTS, giftAt, setGift } from './gifts';
import { decodeTree, encodeTree, mergeTrees, sanitizeTree } from './share';
import { blankSlot, type Workspace } from './workspace';
import type { Tree } from '../types';

const tree = () => sanitizeTree(seedTree('vi'));
const custom = () => setGift(tree(), { slot: 2, surprise: 'heart', label: 'Một ly trà sữa', note: 'Hẹn tối thứ bảy' });

describe('gift box surprises', () => {
  it('gives every box a default, covering all four kinds', () => {
    const kinds = Array.from({ length: GIFT_SLOTS }, (_, i) => giftAt(tree(), i).surprise);
    expect(new Set(kinds)).toEqual(new Set(['heart', 'star', 'snowflake', 'sparkle']));
  });

  it('stores only customised boxes', () => {
    expect(custom().gifts).toHaveLength(1);
    expect(setGift(custom(), { slot: 2, surprise: 'snowflake' }).gifts).toBeUndefined();
  });

  it('loads trees without gift fields unchanged', async () => {
    const legacy = tree();
    expect(legacy).not.toHaveProperty('gifts');
    const viaLink = await decodeTree((await encodeTree(legacy)).data);
    expect(viaLink).not.toHaveProperty('gifts');
    expect(giftAt(viaLink, 1).surprise).toBe('star');
    const viaFile = parseBackup(JSON.stringify(legacy)).trees[0].tree;
    expect(viaFile).not.toHaveProperty('gifts');
    expect(sameTree(viaFile, legacy)).toBe(true);
  });

  it('keeps old backups, whose progress has no gift boxes, as they were', () => {
    const old = { app: 'merryconnect', kind: 'backup', version: 1, trees: [], drafts: {}, progress: { x: { opened: ['a'], rsvp: {} } } };
    expect(parseBackup(JSON.stringify(old)).progress).toEqual(old.progress);
  });

  it('carries custom boxes through links and drops unsafe values', async () => {
    expect((await decodeTree((await encodeTree(custom())).data)).gifts).toEqual(custom().gifts);
    const out = sanitizeTree({ ...tree(), gifts: [{ slot: 9, surprise: 'star' }, { slot: 'a' }, null, { slot: 0, surprise: 'bomb', note: 'x'.repeat(900) }] });
    expect(out.gifts).toEqual([{ slot: 0, surprise: 'heart', note: 'x'.repeat(200) }]);
    expect(sanitizeTree({ ...tree(), gifts: 'nope' })).not.toHaveProperty('gifts');
  });

  it('keeps opened boxes in backups and merges them', () => {
    const ws: Workspace = { tab: 'mine', mine: { tree: custom(), pristine: false }, partner: null };
    const id = ws.mine.tree.id;
    const backup = parseBackup(JSON.stringify(createBackup([], ws, { [id]: { opened: [], rsvp: {}, gifts: [2] } })));
    const plan = planRestore(backup, 'merge', { library: [], workspace: { ...ws, mine: blankSlot('vi') }, progress: { [id]: { opened: [], rsvp: {}, gifts: [4] } } }, 'vi');
    expect(plan.progress[id].gifts).toEqual([4, 2]);
  });

  it('takes a partner’s boxes when merging, keeping mine elsewhere', () => {
    const mine = setGift(tree(), { slot: 0, surprise: 'sparkle' });
    const merged = mergeTrees(mine, custom() as Tree);
    expect(merged.gifts?.map((g) => [g.slot, g.surprise])).toEqual([[0, 'sparkle'], [2, 'heart']]);
  });
});

describe('gift boxes in 3D', () => {
  it.each(['pine', ...ARCHETYPE_IDS.filter((id) => id !== 'classic_pine')] as const)('lifts the lid of an opened %s box only', (kind) => {
    const { gifts } = buildScenery(kind as never, ['#ff0000', '#00ff00', '#0000ff'], ['gifts']);
    expect(gifts.group.children.map((c) => c.userData.giftSlot)).toEqual([0, 1, 2, 3, 4, 5]);
    const lid = (slot: number) => gifts.group.children[slot].getObjectByName('lid') as THREE.Object3D;
    const closed = [lid(0).position.y, lid(1).position.y];
    gifts.update(0, [1], false, true);
    expect(lid(0).position.y).toBeCloseTo(closed[0]);
    expect(lid(1).position.y).toBeGreaterThan(closed[1]);
  });

  it('has no boxes without the decoration', () => {
    expect(buildScenery('pine', ['#ff0000'], []).gifts.group.children).toHaveLength(0);
  });
});
