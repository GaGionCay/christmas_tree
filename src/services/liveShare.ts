/**
 * Live share links (`#live=<id>`), kept in a Supabase table that only the functions in
 * `supabase/live-share.sql` can touch. Off unless both VITE_SUPABASE_ variables are set.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tree } from '../types';
import { fingerprint, prepareLive, sanitizeTree, type Shrink } from '../lib/share';
import { readLive, setOwn, type FollowedShare } from '../lib/liveKeys';
import { secretId } from '../lib/id';
import { shrinkImage } from '../lib/media';

/** The library adds `/rest/v1` and the like itself, so a pasted API address is cut back to the project's. */
export const projectUrl = (url = '') => url.trim().replace(/(\/+rest\/v1)*\/*$/i, '');
const config = () => ({ url: projectUrl(import.meta.env.VITE_SUPABASE_URL), key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined });
export const liveEnabled = () => !!(config().url && config().key);
export const liveUrl = (id: string) => `${location.origin}${location.pathname}#live=${id}`;

let client: Promise<SupabaseClient> | undefined;
/** Loaded on first use, so the library costs nothing to those who never share this way. */
function supabase() {
  const { url, key } = config();
  if (!url || !key) throw new Error('No cloud storage configured');
  client ??= import('@supabase/supabase-js')
    .then(({ createClient }) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }))
    .catch((e) => { client = undefined; throw e; }); // not kept: the next try may get through
  return client;
}
/** Fetched ahead for someone who shares, so that going offline later does not leave the app without it. */
export function prepareSync() {
  if (liveEnabled() && Object.keys(readLive().own).length) void supabase().catch(() => {});
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (await supabase()).rpc(fn, args).abortSignal(AbortSignal.timeout(30_000));
  if (error) throw new Error(error.message);
  return data as T;
}

/** The shared copy, with its tree only if newer than `known`; null once the link has been removed. */
export async function fetchLive(id: string, known = 0): Promise<{ rev: number; tree?: Tree } | null> {
  const found = await call<{ rev: number; tree: unknown } | null>('get_share', { p_id: id, p_known: known });
  if (!found) return null;
  return { rev: found.rev, tree: found.tree ? sanitizeTree(found.tree) : undefined };
}

export type PushResult = 'sent' | 'failed' | 'gone';
export type SyncStatus = 'syncing' | 'synced' | 'failed' | 'gone';
/** A change waits this long for the next one, so a burst of them is sent once. */
export const SYNC_DELAY_MS = 1200;

/** What one shared tree still owes its link. */
interface Job {
  /** The latest tree not sent yet; a newer one simply takes its place. */
  next?: Tree;
  timer?: ReturnType<typeof setTimeout>;
  /** The upload under way. There is never more than one, so an older tree cannot land last. */
  running?: Promise<PushResult | undefined>;
  /** The content last handed over by this tab. */
  seen?: string;
  status?: SyncStatus;
}
const jobs = new Map<string, Job>();
const jobOf = (treeId: string) => jobs.get(treeId) ?? jobs.set(treeId, {}).get(treeId)!;
// normalised first: a tree read back from disk may list the same fields in another order
const contentOf = (tree: Tree) => fingerprint(JSON.stringify(sanitizeTree(tree)));

const listeners = new Set<() => void>();
export const subscribeSync = (changed: () => void) => {
  listeners.add(changed);
  return () => { listeners.delete(changed); };
};
export const syncStatus = (treeId: string) => jobs.get(treeId)?.status;
function mark(job: Job, status: SyncStatus) {
  job.status = status;
  listeners.forEach((fn) => fn());
}
function drop(treeId: string) {
  clearTimeout(jobs.get(treeId)?.timer);
  jobs.delete(treeId);
  listeners.forEach((fn) => fn());
}
/** Forgets everything waiting to be sent, as when all trees are deleted. */
export const resetSync = () => [...jobs.keys()].forEach(drop);

/** Uploads a tree under a new link and keeps its edit key. Resolves to the photos that could not fit. */
export async function createLive(tree: Tree, shrink: Shrink = shrinkImage): Promise<{ id: string; dropped: number }> {
  const sent = contentOf(tree);
  const ready = await prepareLive(tree, shrink);
  const key = secretId();
  const id = await call<string>('create_share', { p_key: key, p_tree: ready.tree });
  setOwn(tree.id, { id, key, sent });
  const job = jobOf(tree.id);
  job.seen = sent;
  mark(job, 'synced');
  return { id, dropped: ready.dropped };
}

async function send(tree: Tree, shrink: Shrink): Promise<PushResult | undefined> {
  const share = readLive().own[tree.id]; // may have been stopped while waiting
  if (!share) return undefined;
  try {
    const content = contentOf(tree);
    const ready = await prepareLive(tree, shrink);
    const rev = await call<number | null>('update_share', { p_id: share.id, p_key: share.key, p_tree: ready.tree });
    if (readLive().own[tree.id]?.id !== share.id) return undefined;
    if (rev === null) { setOwn(tree.id, null); return 'gone'; }
    setOwn(tree.id, { ...share, sent: content });
    return 'sent';
  } catch (e) {
    console.warn('Live link not updated', e);
    return 'failed';
  }
}

/** Sends what is waiting for a tree now. */
export function flushLive(treeId: string, shrink: Shrink = shrinkImage): Promise<PushResult | undefined> {
  const job = jobs.get(treeId);
  if (!job) return Promise.resolve(undefined);
  clearTimeout(job.timer);
  job.timer = undefined;
  if (job.running || !job.next) return job.running ?? Promise.resolve(undefined);
  mark(job, 'syncing');
  job.running = (async () => {
    let result: PushResult | undefined;
    // a change still inside its pause is left to its own timer
    while (job.next && !job.timer) {
      const tree = job.next;
      job.next = undefined;
      result = await send(tree, shrink);
      if (result === 'failed') job.next ??= tree; // kept for a retry, unless there is something newer
      if (result !== 'sent') break;
    }
    job.running = undefined;
    if (jobs.get(treeId) !== job) return result; // stopped or reset meanwhile
    if (result === 'failed' || result === 'gone') mark(job, result);
    else if (!job.next) mark(job, 'synced');
    return result;
  })();
  return job.running;
}
export const flushAllLive = () => jobs.forEach((_, id) => void flushLive(id));
export const retryLive = () => jobs.forEach((job, id) => { if (job.status === 'failed') void flushLive(id); });

/** Call with a tree whenever it may have changed: if it has a link, the change follows after a pause. */
export function scheduleLive(tree: Tree): void {
  if (!liveEnabled()) return;
  const share = readLive().own[tree.id];
  if (!share) return;
  const job = jobOf(tree.id);
  const content = contentOf(tree);
  if (job.seen === content) return;
  const first = job.seen === undefined;
  job.seen = content;
  // on arrival the link may already be up to date; after that any change counts, even one undone
  if (first && share.sent === content) return mark(job, 'synced');
  job.next = tree;
  clearTimeout(job.timer);
  job.timer = setTimeout(() => void flushLive(tree.id), SYNC_DELAY_MS);
  mark(job, 'syncing');
}

/** Sends a tree to its live link at once, changed or not. */
export function pushLive(tree: Tree, shrink: Shrink = shrinkImage): Promise<PushResult | undefined> {
  if (!liveEnabled() || !readLive().own[tree.id]) return Promise.resolve(undefined);
  const job = jobOf(tree.id);
  job.seen = contentOf(tree);
  job.next = tree;
  return flushLive(tree.id, shrink);
}

export async function stopLive(treeId: string): Promise<void> {
  const share = readLive().own[treeId];
  if (!share) return;
  await call('delete_share', { p_id: share.id, p_key: share.key });
  setOwn(treeId, null);
  drop(treeId);
}

/** Calls `changed` on every ping for this link, and once connected. Returns how to stop. */
export function watchLive(id: string, changed: () => void): () => void {
  let stop = () => {};
  let over = false;
  void supabase().then((c) => {
    if (over) return;
    const channel = c.channel(`share:${id}`).on('broadcast', { event: 'updated' }, changed)
      .subscribe((status) => { if (status === 'SUBSCRIBED') changed(); });
    stop = () => void c.removeChannel(channel);
  }).catch((e) => console.warn('Live updates unavailable', e));
  return () => { over = true; stop(); };
}

/** Which link a tree was read from, for whoever then keeps it. */
export const origins = new WeakMap<Tree, FollowedShare>();
