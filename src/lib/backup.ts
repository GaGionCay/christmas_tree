/**
 * JSON backups of everything this browser holds about trees. The file is built field by field from the
 * trees, the opened-card state and the live links' edit keys, so settings, API keys and `.env` values can
 * never end up in it.
 */
import type { Lang, Progress, Role, Rsvp, Tree } from '../types';
import type { TreeRecord } from '../services/treeStorageService';
import { fingerprint, sanitizeTree } from './share';
import { liveStateOf, type LiveState } from './liveKeys';
import { blankSlot, progressKey, type Slot, type Workspace } from './workspace';

const BACKUP_VERSION = 1;

export type AllProgress = Record<string, Progress>;
export interface Backup {
  app: 'merryconnect';
  kind: 'backup';
  version: number;
  exportedAt: string;
  trees: TreeRecord[];
  drafts: Partial<Record<Role, TreeRecord>>;
  progress: AllProgress;
  /** Edit keys of live links, and which gifts follow one. Absent when there are none. */
  live?: LiveState;
}
export type RestoreMode = 'merge' | 'replace';

export class BackupError extends Error {
  constructor(public code: 'json' | 'not-backup' | 'newer' | 'tree') { super(code); }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const content = (t: Tree) => JSON.stringify(sanitizeTree(t));
const newestFirst = (a: TreeRecord, b: TreeRecord) => b.savedAt.localeCompare(a.savedAt);

export function createBackup(library: TreeRecord[], ws: Workspace, progress: AllProgress, live?: LiveState): Backup {
  const drafts: Backup['drafts'] = {};
  const savedAt = new Date().toISOString();
  // an untouched sample or placeholder is not the user's data
  for (const [role, slot] of [['mine', ws.mine], ['received', ws.partner]] as const) {
    if (slot && !slot.pristine) drafts[role] = { tree: slot.tree, role, savedAt };
  }
  const linked = live && (Object.keys(live.own).length || Object.keys(live.in).length);
  return { app: 'merryconnect', kind: 'backup', version: BACKUP_VERSION, exportedAt: savedAt, trees: library, drafts, progress, ...(linked && { live }) };
}

function recordOf(v: unknown, forced?: Role): TreeRecord {
  if (!isObj(v)) throw new BackupError('tree');
  let tree: Tree;
  try { tree = sanitizeTree(v.tree); }
  catch (e) { throw new BackupError(/newer/.test((e as Error).message) ? 'newer' : 'tree'); }
  // older records said `origin` instead of `role`
  const role: Role = forced ?? ((v.role ?? v.origin) === 'received' ? 'received' : 'mine');
  return { tree, role, savedAt: typeof v.savedAt === 'string' ? v.savedAt : '' };
}

function progressOf(v: unknown): AllProgress {
  if (!isObj(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, p]) => isObj(p)).map(([key, p]) => {
    const { opened, rsvp, gifts } = p as Record<string, unknown>;
    const boxes = Array.isArray(gifts) ? gifts.filter((x): x is number => Number.isInteger(x)) : [];
    const replies = Object.entries(isObj(rsvp) ? rsvp : {}).flatMap(([card, r]): [string, Rsvp][] => {
      if (!isObj(r) || (r.status !== 'accepted' && r.status !== 'declined')) return [];
      return [[card, { status: r.status, at: String(r.at ?? ''), ...(typeof r.slot === 'string' && { slot: r.slot }) }]];
    });
    return [key, {
      opened: Array.isArray(opened) ? opened.filter((x): x is string => typeof x === 'string') : [],
      rsvp: Object.fromEntries(replies),
      ...(boxes.length && { gifts: boxes }),
    }];
  }));
}

/** Reads a backup, or a single-tree JSON file from "Share". Anything doubtful rejects the whole file. */
export function parseBackup(text: string): Backup {
  let v: unknown;
  try { v = JSON.parse(text); } catch { throw new BackupError('json'); }
  if (!isObj(v)) throw new BackupError('not-backup');
  const empty = { app: 'merryconnect', kind: 'backup', version: BACKUP_VERSION, exportedAt: '', drafts: {}, progress: {} } as const;
  if (v.kind === undefined && Array.isArray(v.cards)) return { ...empty, trees: [recordOf({ tree: v }, 'mine')] };
  if (v.app !== 'merryconnect' || v.kind !== 'backup' || typeof v.version !== 'number') throw new BackupError('not-backup');
  if (v.version > BACKUP_VERSION) throw new BackupError('newer');
  if (!Array.isArray(v.trees)) throw new BackupError('not-backup');
  const drafts: Backup['drafts'] = {};
  const rawDrafts = isObj(v.drafts) ? v.drafts : {};
  for (const role of ['mine', 'received'] as const) if (rawDrafts[role]) drafts[role] = recordOf(rawDrafts[role], role);
  return {
    ...empty,
    exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '',
    trees: v.trees.map((r) => recordOf(r)),
    drafts,
    progress: progressOf(v.progress),
    ...(v.live !== undefined && { live: liveStateOf(v.live) }),
  };
}

/** How many distinct trees a backup holds, counting unsaved drafts. */
export const backupSize = (b: Backup) =>
  new Set([...b.trees, ...Object.values(b.drafts)].map((r) => progressKey(r.role, r.tree.id))).size;

export interface RestorePlan {
  /** Library records to write. */
  trees: TreeRecord[];
  workspace: Workspace;
  progress: AllProgress;
  added: number;
  copied: number;
}

const slotOf = (r: TreeRecord): Slot => ({ tree: r.tree, pristine: false });

/** Everything on this browser is swapped for the backup. */
function planReplace(backup: Backup, lang: Lang): RestorePlan {
  const trees = new Map(backup.trees.map((r) => [progressKey(r.role, r.tree.id), r]));
  // every received gift is also filed in the library
  const gift = backup.drafts.received;
  if (gift && !trees.has(progressKey('received', gift.tree.id))) trees.set(progressKey('received', gift.tree.id), gift);
  const list = [...trees.values()].sort(newestFirst);
  const mine = backup.drafts.mine ?? list.find((r) => r.role === 'mine');
  const partner = backup.drafts.received ?? list.find((r) => r.role === 'received');
  return {
    trees: list,
    workspace: { tab: 'mine', mine: mine ? slotOf(mine) : blankSlot(lang), partner: partner ? slotOf(partner) : null },
    progress: backup.progress,
    added: list.length,
    copied: 0,
  };
}

function joinProgress(mine: Progress | undefined, theirs: Progress): Progress {
  const gifts = [...new Set([...(mine?.gifts ?? []), ...(theirs.gifts ?? [])])];
  return {
    opened: [...new Set([...(mine?.opened ?? []), ...theirs.opened])],
    rsvp: { ...theirs.rsvp, ...mine?.rsvp },
    ...(gifts.length && { gifts }),
  };
}

/**
 * Adds the backup to what is here. Nothing that exists is changed: a tree that differs from the one with
 * its id is added as a copy, under an id made from its content so that a second import adds nothing.
 */
function planMerge(backup: Backup, library: TreeRecord[], ws: Workspace, progress: AllProgress, lang: Lang): RestorePlan {
  const saved = new Map(library.map((r) => [progressKey(r.role, r.tree.id), r.tree]));
  // what is on screen may not be in the library yet, and counts as existing too
  const held = new Map(saved);
  if (!ws.mine.pristine) held.set(progressKey('mine', ws.mine.tree.id), ws.mine.tree);
  if (ws.partner) held.set(progressKey('received', ws.partner.tree.id), ws.partner.tree);

  const trees: TreeRecord[] = [];
  const nextProgress = { ...progress };
  let added = 0;
  let copied = 0;
  const add = (r: TreeRecord): TreeRecord => {
    const from = progressKey(r.role, r.tree.id);
    const old = held.get(from);
    let tree = r.tree;
    if (old && content(old) !== content(tree)) {
      const suffix = lang === 'vi' ? '(sao lưu)' : '(backup)';
      tree = { ...tree, id: `bk-${fingerprint(content(tree))}`, title: `${tree.title.slice(0, 59 - suffix.length)} ${suffix}` };
    }
    const key = progressKey(r.role, tree.id);
    const record = { ...r, tree: saved.get(key) ?? tree };
    if (!saved.has(key)) {
      saved.set(key, tree);
      held.set(key, tree);
      trees.push(record);
      if (tree.id === r.tree.id) added++;
      else copied++;
    }
    if (backup.progress[from]) nextProgress[key] = joinProgress(nextProgress[key], backup.progress[from]);
    return record;
  };

  const sorted = [...backup.trees].sort(newestFirst).map(add);
  const draft = (role: Role) => (backup.drafts[role] ? add(backup.drafts[role]) : sorted.find((r) => r.role === role));
  const mineDraft = draft('mine');
  const giftDraft = draft('received');

  // only an empty or untouched space takes a tree from the backup onto the screen
  const partner = ws.partner ?? (giftDraft ? slotOf(giftDraft) : null);
  let mine = ws.mine.pristine && mineDraft ? slotOf(mineDraft) : ws.mine;
  if (partner && mine.auto === 'sample') mine = blankSlot(lang);
  return { trees, workspace: { tab: ws.tab, mine, partner }, progress: nextProgress, added, copied };
}

export const planRestore = (
  backup: Backup, mode: RestoreMode, current: { library: TreeRecord[]; workspace: Workspace; progress: AllProgress }, lang: Lang,
): RestorePlan => (mode === 'replace'
  ? planReplace(backup, lang)
  : planMerge(backup, current.library, current.workspace, current.progress, lang));
