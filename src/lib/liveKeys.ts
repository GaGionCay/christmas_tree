/**
 * What this browser knows about live links, by tree id: the edit keys of the trees it shares, and which
 * link each received gift follows. Kept apart from the trees, so a key never travels inside one.
 */
/** `sent` fingerprints the tree the link last got, so a reload knows whether anything is still owed to it. */
export interface OwnShare { id: string; key: string; sent?: string }
export interface FollowedShare { id: string }
export interface LiveState { own: Record<string, OwnShare>; in: Record<string, FollowedShare> }

const KEY = 'merryconnect.v1.live';
const ID = /^[0-9a-f]{32}$/;
export const isShareId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

const entries = (v: unknown) => (v && typeof v === 'object' ? Object.entries(v as Record<string, Record<string, unknown>>) : []);

/** Validates stored or imported JSON. */
export function liveStateOf(v: unknown): LiveState {
  const raw = (v ?? {}) as { own?: unknown; in?: unknown };
  return {
    own: Object.fromEntries(entries(raw.own).filter(([, s]) => isShareId(s?.id) && isShareId(s?.key)).map(([t, s]) => [t, { id: s.id as string, key: s.key as string, ...(typeof s.sent === 'string' && { sent: s.sent }) }])),
    in: Object.fromEntries(entries(raw.in).filter(([, s]) => isShareId(s?.id)).map(([t, s]) => [t, { id: s.id as string }])),
  };
}

export function readLive(): LiveState {
  try { return liveStateOf(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return { own: {}, in: {} }; }
}

/** Throws when storage is full or blocked: a key that is not kept cannot be got back. */
function write(state: LiveState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export const clearLive = () => localStorage.removeItem(KEY);

export function setOwn(treeId: string, share: OwnShare | null) {
  const s = readLive();
  if (share) s.own[treeId] = share;
  else delete s.own[treeId];
  write(s);
}

export function setFollowed(treeId: string, share: FollowedShare | null) {
  const s = readLive();
  if (share) s.in[treeId] = share;
  else delete s.in[treeId];
  write(s);
}

/** From a backup: adds what is missing here. */
export function addLive(state: LiveState) {
  const mine = readLive();
  write({ own: { ...state.own, ...mine.own }, in: { ...state.in, ...mine.in } });
}
