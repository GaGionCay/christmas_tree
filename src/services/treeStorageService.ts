/**
 * Where trees live.
 *  - IndexedDB holds full trees (photos included); localStorage holds a small index for listing.
 *  - An optional remote adapter mirrors saves to a personal backend (VITE_STORAGE_API_URL).
 */
import type { Role, Tree } from '../types';
import { sanitizeTree } from '../lib/share';
import { secretId, uid } from '../lib/id';
import type { Auto, Workspace } from '../lib/workspace';

export interface TreeMeta {
  id: string;
  title: string;
  fromName: string;
  forName: string;
  archetype?: Tree['archetype'];
  style: Tree['style'];
  palette: Tree['palette'];
  lights: Tree['lights'];
  colors?: Tree['colors'];
  topper?: Tree['topper'];
  cardCount: number;
  role: Role;
  savedAt: string;
}
export interface TreeRecord {
  tree: Tree;
  role: Role;
  savedAt: string;
  /** The built-in sample that nobody has touched: not worth keeping in the library. */
  pristine?: boolean;
  /** See `Slot.auto`. Missing only in drafts saved by older versions. */
  auto?: Auto;
}

export const sameTree = (a: Tree, b: Tree) => JSON.stringify(sanitizeTree(a)) === JSON.stringify(sanitizeTree(b));

/** Implement this to plug in another backend (Supabase, Firebase, …). */
export interface RemoteTreeAdapter {
  get(id: string): Promise<unknown>;
  put(id: string, tree: Tree): Promise<void>;
  remove(id: string): Promise<void>;
}

export function restAdapter(base: string, key?: string): RemoteTreeAdapter {
  const call = async (id: string, init: RequestInit = {}) => {
    const res = await fetch(`${base.replace(/\/$/, '')}/trees/${encodeURIComponent(id)}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Storage API returned HTTP ${res.status}`);
    return res;
  };
  return {
    get: async (id) => (await call(id)).json(),
    put: async (id, tree) => void (await call(id, { method: 'PUT', body: JSON.stringify(tree) })),
    remove: async (id) => void (await call(id, { method: 'DELETE' })),
  };
}

const env = import.meta.env;
export const remote: RemoteTreeAdapter | null = env.VITE_STORAGE_API_URL
  ? restAdapter(env.VITE_STORAGE_API_URL, env.VITE_STORAGE_API_KEY)
  : null;

const DB = 'merryconnect';
const INDEX_KEY = 'merryconnect.v2.index';
const DRAFT_KEY = 'merryconnect.v2.draft';

let dbPromise: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('trees');
        req.result.createObjectStore('draft');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

async function run<T>(store: 'trees' | 'draft', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    // resolve only once committed, so a quota failure is not reported as success
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
  });
}

const hasIdb = () => typeof indexedDB !== 'undefined';

/** A tree can be in both spaces (e.g. testing your own link), so each space has its own entry. */
const libraryKey = (id: string, role: Role) => (role === 'received' ? `in:${id}` : id);
/** Older records said `origin: 'created' | 'received'`. */
const roleOf = (r: { role?: unknown; origin?: unknown }): Role => ((r.role ?? r.origin) === 'received' ? 'received' : 'mine');
const isEntry = (m: TreeMeta, id: string, role: Role) => m.id === id && m.role === role;

function readIndex(): TreeMeta[] {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(v) ? v.map((m) => ({ ...m, role: roleOf(m) })) : [];
  } catch { return []; }
}
const writeIndex = (list: TreeMeta[]) => localStorage.setItem(INDEX_KEY, JSON.stringify(list));

const metaOf = ({ tree, role, savedAt }: TreeRecord): TreeMeta => ({
  id: tree.id, title: tree.title, fromName: tree.fromName, forName: tree.forName,
  archetype: tree.archetype, style: tree.style, palette: tree.palette, lights: tree.lights, colors: tree.colors, topper: tree.topper,
  cardCount: tree.cards.length, role, savedAt,
});

function parseRecord(v: unknown): TreeRecord | null {
  const r = v as (Partial<TreeRecord> & { origin?: unknown }) | undefined;
  if (!r?.tree) return null;
  try {
    return { tree: sanitizeTree(r.tree), role: roleOf(r), savedAt: String(r.savedAt ?? ''), pristine: r.pristine === true, auto: r.auto };
  } catch { return null; }
}

const draftSlot = (role: Role) => (role === 'mine'
  ? { key: 'current', fallback: DRAFT_KEY }
  : { key: 'partner', fallback: `${DRAFT_KEY}.partner` });

export const treeStorage = {
  /** Newest first. */
  async list(): Promise<TreeMeta[]> {
    let index = readIndex();
    // rebuild the index if it was lost while the trees survived
    if (!index.length && hasIdb()) {
      const all = await run<unknown[]>('trees', 'readonly', (s) => s.getAll());
      index = all.map(parseRecord).filter((r): r is TreeRecord => !!r).map(metaOf);
      if (index.length) writeIndex(index);
    }
    return [...index].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  },

  async get(id: string, role: Role = 'mine'): Promise<TreeRecord | null> {
    const found = parseRecord(await run('trees', 'readonly', (s) => s.get(libraryKey(id, role))));
    if (found || role === 'mine') return found;
    // gifts saved before the two spaces were separated sit under the plain id
    const old = parseRecord(await run('trees', 'readonly', (s) => s.get(id)));
    return old?.role === 'received' ? old : null;
  },

  /** Saves locally; trees you built are also mirrored to the remote backend if one is configured. */
  async save(tree: Tree, role: Role): Promise<{ remoteError?: string }> {
    const record: TreeRecord = { tree, role, savedAt: new Date().toISOString() };
    await run('trees', 'readwrite', (s) => s.put(record, libraryKey(tree.id, role)));
    if (role === 'received') {
      const old = parseRecord(await run('trees', 'readonly', (s) => s.get(tree.id)));
      if (old?.role === 'received') await run('trees', 'readwrite', (s) => s.delete(tree.id));
    }
    writeIndex([metaOf(record), ...readIndex().filter((m) => !isEntry(m, tree.id, role))]);
    void navigator.storage?.persist?.();
    if (!remote || role === 'received') return {};
    try { await remote.put(tree.id, tree); return {}; }
    catch (e) { return { remoteError: e instanceof Error ? e.message : String(e) }; }
  },

  /** Saves a tree that came from outside; a differing saved version with the same id is kept as a copy. */
  async importTree(tree: Tree, role: Role, backupSuffix: string) {
    const old = await this.get(tree.id, role);
    if (old && !sameTree(old.tree, tree)) {
      await this.save({ ...old.tree, id: uid(), title: `${old.tree.title} ${backupSuffix}`.slice(0, 60) }, role);
    }
    return this.save(tree, role);
  },

  async remove(id: string, role: Role) {
    // the role check stops a delete in My Tree from taking a gift still filed under the plain id
    if ((await this.get(id, role))?.role === role) {
      await run('trees', 'readwrite', (s) => s.delete(libraryKey(id, role)));
      if (role === 'received') {
        const old = parseRecord(await run('trees', 'readonly', (s) => s.get(id)));
        if (old?.role === 'received') await run('trees', 'readwrite', (s) => s.delete(id));
      }
    }
    writeIndex(readIndex().filter((m) => !isEntry(m, id, role)));
    if (role === 'mine') await remote?.remove(id).catch(() => {});
  },

  /** Every saved tree with its photos, for a backup. `unreadable` counts records that cannot be exported. */
  async readAll(): Promise<{ records: TreeRecord[]; unreadable: number }> {
    if (!hasIdb()) return { records: [], unreadable: 0 };
    const all = await run<unknown[]>('trees', 'readonly', (s) => s.getAll());
    const records = all.map(parseRecord).filter((r): r is TreeRecord => !!r);
    return { records, unreadable: all.length - records.length };
  },

  /**
   * Writes a restore or reset in one transaction: a failure (such as a full disk) changes nothing.
   * With `replace`, every tree not listed is deleted. The remote backend is never touched.
   */
  async writeAll(trees: TreeRecord[], ws: Workspace, replace: boolean) {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['trees', 'draft'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
      try {
        const library = tx.objectStore('trees');
        if (replace) library.clear();
        for (const r of trees) library.put(r, libraryKey(r.tree.id, r.role));
        const drafts = tx.objectStore('draft');
        for (const [role, slot] of [['mine', ws.mine], ['received', ws.partner]] as const) {
          if (!slot) drafts.delete(draftSlot(role).key);
          else drafts.put({ tree: slot.tree, role, pristine: slot.pristine, auto: slot.auto, savedAt: new Date().toISOString() }, draftSlot(role).key);
        }
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
    for (const role of ['mine', 'received'] as const) localStorage.removeItem(draftSlot(role).fallback);
    const added = trees.map(metaOf);
    const kept = replace ? [] : readIndex().filter((m) => !added.some((a) => isEntry(m, a.id, a.role)));
    try { writeIndex([...added, ...kept]); }
    catch { localStorage.removeItem(INDEX_KEY); } // rebuilt from the trees on the next listing
    void navigator.storage?.persist?.();
  },

  /** The tree on screen in one space. Falls back to localStorage where IndexedDB is unavailable. */
  async loadDraft(role: Role = 'mine'): Promise<TreeRecord | null> {
    const slot = draftSlot(role);
    if (hasIdb()) {
      try {
        const r = parseRecord(await run('draft', 'readonly', (s) => s.get(slot.key)));
        if (r) return r;
      } catch (e) { console.warn('IndexedDB unavailable', e); }
    }
    try { return parseRecord(JSON.parse(localStorage.getItem(slot.fallback) ?? 'null')); } catch { return null; }
  },

  async saveDraft(tree: Tree, role: Role, pristine = false, auto: Auto = 'none') {
    const slot = draftSlot(role);
    const record: TreeRecord = { tree, role, pristine, auto, savedAt: new Date().toISOString() };
    if (hasIdb()) {
      try {
        await run('draft', 'readwrite', (s) => s.put(record, slot.key));
        localStorage.removeItem(slot.fallback);
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'QuotaExceededError') throw e;
      }
    }
    localStorage.setItem(slot.fallback, JSON.stringify(record));
  },

  /** Empties a space's on-screen copy, including a gift an older version left in My Tree's place. */
  async clearDraft(role: Role) {
    const slot = draftSlot(role);
    localStorage.removeItem(slot.fallback);
    if (!hasIdb()) return;
    await run('draft', 'readwrite', (s) => s.delete(slot.key));
    if (role === 'received' && (await this.loadDraft('mine'))?.role === 'received') {
      await run('draft', 'readwrite', (s) => s.delete(draftSlot('mine').key));
      localStorage.removeItem(draftSlot('mine').fallback);
    }
  },

  /** Uploads a copy under an unguessable id and returns it. Needs a remote backend. */
  async publish(tree: Tree): Promise<string> {
    if (!remote) throw new Error('No cloud storage configured');
    const id = secretId();
    await remote.put(id, tree);
    return id;
  },

  async fetchShared(id: string): Promise<Tree> {
    if (!remote) throw new Error('No cloud storage configured');
    return sanitizeTree(await remote.get(id));
  },

  /** True when the browser says storage is over 80% full. */
  async nearlyFull(): Promise<boolean> {
    const e = await navigator.storage?.estimate?.();
    return !!e?.quota && (e.usage ?? 0) / e.quota > 0.8;
  },
};
