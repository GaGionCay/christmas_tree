import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Card, Lang, Progress, Role, Rsvp, Tree } from './types';
import { seedTree, upgradeSample } from './data/seed';
import { sanitizeTree } from './lib/share';
import { sameTree, treeStorage } from './services/treeStorageService';
import { emptyTree } from './data/templates';
import { isShareHash } from './lib/link';
import { addLive, clearLive, readLive } from './lib/liveKeys';
import { flushAllLive, prepareSync, pushLive, resetSync, retryLive, scheduleLive, type PushResult } from './services/liveShare';
import { createBackup, planRestore, type AllProgress, type Backup, type RestoreMode } from './lib/backup';
import { blankSlot, keepInLibrary, place, progressKey, unopenedCount, type Slot, type Workspace } from './lib/workspace';

const KEY = { legacyTree: 'merryconnect.v1.tree', progress: 'merryconnect.v1.progress', lang: 'merryconnect.v2.lang', tab: 'merryconnect.v3.tab', repaired: 'merryconnect.v4.repaired' };

/** Kept for this browser session only: a reload stays put, a new visit opens My Tree. */
const sessionTab = (): Role => {
  try { return sessionStorage.getItem(KEY.tab) === 'received' ? 'received' : 'mine'; } catch { return 'mine'; }
};

const read = (k: string): unknown => {
  try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; }
};

interface OpenOptions {
  /** Drop what is being replaced instead of keeping it in the library. */
  discard?: boolean;
  /** The new tree counts as untouched until it is edited. */
  pristine?: boolean;
  /** A newer version of the same received gift: it replaces the old one, with no copy kept of it. */
  update?: boolean;
}

interface Store {
  /** The tree of the open tab (My Tree's when the partner tab is still empty). */
  tree: Tree;
  /** Your own tree as stored, without sample text swapped for the current language. */
  myTree: Tree;
  /** The open tab. */
  role: Role;
  /** Only your own tree can be edited. */
  canEdit: boolean;
  /** True when there is no tree of your own yet: My Tree shows an empty state. */
  mineEmpty: boolean;
  /** The received gift, if any. */
  partner: Tree | undefined;
  /** Cards in the received gift that have not been opened. */
  unopened: number;
  switchTab: (role: Role) => void;
  progress: Progress;
  lang: Lang;
  storageError: boolean;
  t: (en: string, vi: string) => string;
  setLang: (l: Lang) => void;
  /** Edits your own tree; a received gift is never changed. */
  setTree: (fn: (t: Tree) => Tree) => void;
  /** Puts a tree in one space and opens that tab. What it replaces is kept in the library first. */
  openTree: (next: Tree, role: Role, options?: OpenOptions) => Promise<boolean>;
  /** `live` says how sending it to the tree's live link went, if it has one. */
  saveToLibrary: () => Promise<{ remoteError?: string; live?: PushResult }>;
  /** A newer version of a received gift, from its live link. */
  updateReceived: (next: Tree) => Promise<boolean>;
  /** True when your own tree differs from its copy in My Trees, or has none. The untouched sample does not count. */
  hasUnsavedChanges: () => Promise<boolean>;
  /** Removes a tree for good: library, screen and progress. Resolves to the tree now shown in its place, if it was open. */
  deleteTree: (id: string, role: Role) => Promise<Tree | null>;
  saveCard: (c: Card) => void;
  removeCard: (id: string) => void;
  markOpened: (id: string) => void;
  openGift: (slot: number) => void;
  answer: (id: string, rsvp: Rsvp) => void;
  resetProgress: () => void;
  /** Drops the opened and answered state of every card, for when all of them are taken off the tree. */
  forgetCards: () => void;
  /** Shuts gift boxes again (all of them without `slots`): what is in them now has not been seen. */
  closeGifts: (slots?: readonly number[]) => void;
  /** Everything this browser holds about trees, including edits not saved yet. */
  exportBackup: () => Promise<{ backup: Backup; unreadable: number }>;
  restoreBackup: (backup: Backup, mode: RestoreMode) => Promise<{ added: number; copied: number }>;
  /** Deletes every tree and all opened-card state on this device. Preferences stay. */
  resetData: () => Promise<void>;
  /** Counts restores and resets, so that lists of saved trees can reload. */
  revision: number;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

const EMPTY: Progress = { opened: [], rsvp: {} };
const fill = (p?: Partial<Progress>): Progress => ({ opened: p?.opened ?? [], rsvp: p?.rsvp ?? {}, gifts: p?.gifts ?? [] });

/** Someone who received a gift gets no sample in My Tree, only an empty state until they make a tree. */
async function loadInitial(lang: Lang): Promise<Workspace> {
  const [current, received] = await Promise.all([
    treeStorage.loadDraft('mine').catch(() => null),
    treeStorage.loadDraft('received').catch(() => null),
  ]);
  const upgraded = read(KEY.tab) !== null; // set once this device has the two spaces
  let mine: Slot | null = current?.role === 'mine' ? current : null;
  let partner: Slot | null = received;
  // before the two tabs, a received gift could be the one and only tree on screen
  const movedGift = current?.role === 'received' && !partner ? current : null;
  if (movedGift) {
    partner = movedGift;
    await treeStorage.saveDraft(movedGift.tree, 'received').catch(() => {});
    await treeStorage.importTree(movedGift.tree, 'received', '(old)').catch(() => {});
  }
  // The old delete button left the gift on screen after removing it from the list. Every gift is filed
  // there on arrival, so one that is missing was deleted. Checked once, so a gift that merely failed to
  // be filed later (storage full) is never dropped.
  if (read(KEY.repaired) === null) {
    try {
      if (partner && !movedGift && !(await treeStorage.get(partner.tree.id, 'received'))) {
        await treeStorage.clearDraft('received');
        forgetProgress(partner.tree.id);
        partner = null;
      }
      localStorage.setItem(KEY.repaired, '1');
    } catch { /* storage unavailable: try again next time */ }
  }
  if (!mine) {
    const latest = (await treeStorage.list().catch(() => [])).find((m) => m.role === 'mine');
    mine = latest ? await treeStorage.get(latest.id).catch(() => null) : null;
  }
  if (!mine) {
    // version 1 kept the tree in localStorage; it is left there untouched
    try { mine = { tree: upgradeSample(sanitizeTree(read(KEY.legacyTree)), lang) }; }
    catch {
      const giftFirst = !!partner || isShareHash(globalThis.location?.hash ?? '');
      mine = giftFirst ? blankSlot(lang) : { tree: seedTree(lang), pristine: true, auto: 'sample' };
    }
  }
  // drafts from before `auto` was recorded
  if (mine.pristine && !mine.auto) mine = { ...mine, auto: mine.tree.cards.length ? 'sample' : 'blank' };
  if (partner && mine.auto === 'sample') mine = blankSlot(lang);
  if (!upgraded) await moveGiftProgress(partner?.tree.id);
  try { localStorage.setItem(KEY.tab, '1'); } catch { /* checked again next time */ }
  return { tab: movedGift ? 'received' : sessionTab(), mine, partner };
}

function forgetProgress(giftId: string) {
  const all = (read(KEY.progress) as AllProgress | null) ?? {};
  delete all[progressKey('received', giftId)];
  localStorage.setItem(KEY.progress, JSON.stringify(all));
}

/** Progress on gifts used to be stored under the plain tree id. Copy it once, on upgrade. */
async function moveGiftProgress(openId?: string) {
  const all = (read(KEY.progress) as AllProgress | null) ?? {};
  const saved = (await treeStorage.list().catch(() => [])).filter((m) => m.role === 'received').map((m) => m.id);
  for (const id of openId ? [openId, ...saved] : saved) {
    if (all[id]) all[progressKey('received', id)] ??= all[id];
  }
  try { localStorage.setItem(KEY.progress, JSON.stringify(all)); } catch { /* the gift just shows as unopened */ }
}

const storedLang = (): Lang => (read(KEY.lang) === 'en' ? 'en' : 'vi');

export function StoreProvider({ children }: { children: ReactNode }) {
  const [initial, setInitial] = useState<Workspace | null>(null);
  useEffect(() => {
    let live = true;
    void loadInitial(storedLang()).then((d) => live && setInitial(d));
    return () => { live = false; };
  }, []);
  if (!initial) return <p className="flex h-dvh items-center justify-center text-slate-400">✨ Đang mở cây thông…</p>;
  return <Loaded initial={initial}>{children}</Loaded>;
}

/** Debounced save of one space: a tree with photos is large, and sliders change it many times a second. */
function useAutosave(slot: Slot | null, role: Role, onResult: (failed: boolean) => void, frozen: { readonly current: boolean }) {
  const latest = useRef(slot);
  latest.current = slot;
  const dirty = useRef(false);
  const flush = useCallback(() => {
    const s = latest.current;
    if (frozen.current || !dirty.current || !s) return;
    dirty.current = false;
    treeStorage.saveDraft(s.tree, role, s.pristine, s.auto).then(
      () => onResult(false),
      () => { dirty.current = true; onResult(true); },
    );
  }, [role, onResult, frozen]);
  useEffect(() => {
    dirty.current = true;
    const timer = setTimeout(flush, 250);
    return () => clearTimeout(timer);
  }, [slot, flush]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', flush); };
  }, [flush]);
}

function Loaded({ initial, children }: { initial: Workspace; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(storedLang);
  const [ws, setWs] = useState<Workspace>(initial);
  const [all, setAll] = useState<AllProgress>(() => (read(KEY.progress) as AllProgress) ?? {});
  const [storageError, setStorageError] = useState(false);
  const role = ws.tab;
  const tree = role === 'received' && ws.partner ? ws.partner.tree : ws.mine.tree;
  const shown: Role = tree === ws.mine.tree ? 'mine' : 'received';

  const latest = useRef(ws);
  latest.current = ws;
  // set while a restore or reset rewrites storage, so that no autosave puts the old trees back
  const frozen = useRef(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => { frozen.current = false; }, [revision]);
  useAutosave(ws.mine, 'mine', setStorageError, frozen);
  useAutosave(ws.partner, 'received', setStorageError, frozen);
  const latestProgress = useRef(all);
  latestProgress.current = all;
  // every change to your own tree follows to its live link, whichever control made it
  useEffect(() => { scheduleLive(ws.mine.tree); }, [ws.mine.tree]);
  useEffect(() => {
    prepareSync();
    // leaving the tab may be the last chance to send
    const hidden = () => { if (document.hidden) flushAllLive(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('online', retryLive);
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('online', retryLive); };
  }, []);
  useEffect(() => {
    void treeStorage.nearlyFull().then((full) => full && setStorageError(true));
  }, [tree.cards.length]);

  useEffect(() => {
    try { localStorage.setItem(KEY.progress, JSON.stringify(all)); } catch { setStorageError(true); }
  }, [all]);
  useEffect(() => {
    try { localStorage.setItem(KEY.lang, JSON.stringify(lang)); } catch { /* kept for this visit only */ }
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    try { sessionStorage.setItem(KEY.tab, ws.tab); } catch { /* a reload opens My Tree */ }
  }, [ws.tab]);

  const pkey = progressKey(shown, tree.id);
  const progress = useMemo(() => fill(all[pkey]), [all, pkey]);
  const patchProgress = useCallback(
    (fn: (p: Progress) => Progress) => setAll((a) => ({ ...a, [pkey]: fn(fill(a[pkey] ?? EMPTY)) })),
    [pkey],
  );
  const setTree = useCallback(
    (fn: (t: Tree) => Tree) => setWs((w) => ({ ...w, mine: { tree: fn(w.mine.tree), pristine: false } })),
    [],
  );
  const switchTab = useCallback((tab: Role) => setWs((w) => (w.tab === tab ? w : { ...w, tab })), []);

  // Sample cards follow the language toggle until someone edits them.
  const localized = useMemo<Tree>(
    () => ({ ...tree, cards: tree.cards.map((c) => (c.alt ? { ...c, ...c.alt[lang] } : c)) }),
    [tree, lang],
  );
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en);

  const openTree = async (next: Tree, nextRole: Role, { discard, pristine, update }: OpenOptions = {}) => {
    const cur = nextRole === 'mine' ? latest.current.mine : latest.current.partner;
    try {
      if (update) await treeStorage.save(next, nextRole);
      else if (!discard) await keepInLibrary(cur, next, nextRole, t('(previous)', '(bản cũ)'));
    } catch {
      setStorageError(true);
      // never replace a tree that could not be kept; an empty space has nothing to lose
      if (cur && !cur.pristine) return false;
    }
    setWs((w) => place(w, next, nextRole, pristine, lang));
    return true;
  };

  const deleteTree = async (id: string, from: Role) => {
    await treeStorage.remove(id, from);
    const key = from === 'mine' ? 'mine' : 'partner';
    const open = latest.current[key]?.tree.id === id;
    let next: Slot | null = null;
    if (open) {
      // the newest remaining tree of that space takes its place
      for (const m of (await treeStorage.list()).filter((x) => x.role === from)) {
        next = await treeStorage.get(m.id, from);
        if (next) break;
      }
      if (!next && from === 'mine') {
        const old = latest.current.mine.tree;
        next = { tree: { ...emptyTree(lang), fromName: old.fromName, forName: old.forName }, pristine: true };
      }
      const slot = next && { tree: next.tree, pristine: next.pristine };
      // updated before any save can run, so a pending autosave cannot write the deleted tree back
      latest.current = { ...latest.current, [key]: slot };
      setWs((w) => ({ ...w, [key]: slot }));
      if (slot) await treeStorage.saveDraft(slot.tree, from, slot.pristine);
      else await treeStorage.clearDraft(from);
    }
    // a gift's progress may also sit under the plain id (older versions), unless My Tree uses that id
    const plainIsMine = from === 'received' && (latest.current.mine.tree.id === id || !!(await treeStorage.get(id, 'mine')));
    setAll((a) => {
      const rest = { ...a };
      delete rest[progressKey(from, id)];
      if (!plainIsMine) delete rest[id];
      return rest;
    });
    return next?.tree ?? null;
  };

  const rewrite = async (trees: Parameters<typeof treeStorage.writeAll>[0], next: Workspace, progress: AllProgress, replace: boolean) => {
    await treeStorage.writeAll(trees, next, replace);
    // otherwise a tree from version 1 would come back on a later visit
    if (replace) localStorage.removeItem(KEY.legacyTree);
    latest.current = next;
    setWs(next);
    setAll(progress);
    setStorageError(false);
    setRevision((n) => n + 1);
  };
  const frozenWhile = async <T,>(fn: () => Promise<T>) => {
    frozen.current = true;
    try { return await fn(); }
    catch (e) { frozen.current = false; throw e; }
  };

  const value: Store = {
    tree: localized,
    myTree: ws.mine.tree,
    role,
    canEdit: role === 'mine',
    mineEmpty: ws.mine.auto === 'blank',
    partner: ws.partner?.tree,
    unopened: ws.partner ? unopenedCount(ws.partner.tree, all[progressKey('received', ws.partner.tree.id)]) : 0,
    switchTab,
    progress,
    lang,
    storageError,
    t,
    setLang,
    setTree,
    openTree,
    deleteTree,
    hasUnsavedChanges: async () => {
      const { tree: mine, pristine } = latest.current.mine;
      if (pristine) return false;
      const kept = await treeStorage.get(mine.id, 'mine').catch(() => null);
      return !kept || !sameTree(kept.tree, mine);
    },
    saveToLibrary: async () => {
      setTree((x) => x); // it is being kept, so it is no longer a throwaway sample
      const saving = latest.current.mine.tree;
      const local = await treeStorage.save(saving, 'mine');
      const live = await pushLive(saving);
      return { ...local, ...(live && { live }) };
    },
    // a gift that is not the one on screen is only filed, so an update never switches tabs
    updateReceived: async (next) => {
      try {
        await treeStorage.save(next, 'received');
        // written now, not by the debounced autosave: the new revision is noted right after this
        if (latest.current.partner?.tree.id === next.id) await treeStorage.saveDraft(next, 'received');
        setWs((w) => (w.partner?.tree.id === next.id ? { ...w, partner: { tree: next, pristine: false } } : w));
        return true;
      } catch {
        setStorageError(true);
        return false;
      }
    },
    saveCard: (card) =>
      setTree((x) => ({
        ...x,
        cards: x.cards.some((c) => c.id === card.id) ? x.cards.map((c) => (c.id === card.id ? card : c)) : [...x.cards, card],
      })),
    removeCard: (id) => setTree((x) => ({ ...x, cards: x.cards.filter((c) => c.id !== id) })),
    markOpened: (id) => patchProgress((p) => (p.opened.includes(id) ? p : { ...p, opened: [...p.opened, id] })),
    openGift: (slot) => patchProgress((p) => (p.gifts?.includes(slot) ? p : { ...p, gifts: [...(p.gifts ?? []), slot] })),
    answer: (id, rsvp) => patchProgress((p) => ({ ...p, rsvp: { ...p.rsvp, [id]: rsvp } })),
    resetProgress: () => patchProgress(() => EMPTY),
    forgetCards: () => patchProgress((p) => ({ ...p, opened: [], rsvp: {} })),
    closeGifts: (slots) => patchProgress((p) => ({ ...p, gifts: slots ? p.gifts?.filter((x) => !slots.includes(x)) : [] })),
    revision,
    exportBackup: async () => {
      const { records, unreadable } = await treeStorage.readAll();
      return { backup: createBackup(records, latest.current, latestProgress.current, readLive()), unreadable };
    },
    restoreBackup: (backup, mode) => frozenWhile(async () => {
      const library = mode === 'merge' ? (await treeStorage.readAll()).records : [];
      const plan = planRestore(backup, mode, { library, workspace: latest.current, progress: latestProgress.current }, lang);
      await rewrite(plan.trees, plan.workspace, plan.progress, mode === 'replace');
      // keys already here are never thrown away: they cannot be got back
      if (backup.live) addLive(backup.live);
      return { added: plan.added, copied: plan.copied };
    }),
    resetData: () => frozenWhile(async () => {
      await rewrite([], { tab: 'mine', mine: blankSlot(lang), partner: null }, {}, true);
      clearLive();
      resetSync();
    }),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
