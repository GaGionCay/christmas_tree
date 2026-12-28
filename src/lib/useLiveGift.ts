import { useEffect, useRef } from 'react';
import type { Tree } from '../types';
import { readLive, setFollowed } from './liveKeys';
import { fetchLive, liveEnabled, watchLive } from '../services/liveShare';

/** A ping can be missed, by a sleeping phone or a dropped socket, so the link is also asked now and then. */
export const LIVE_POLL_MS = 60_000;

/** Keeps the received gift in step with its live link, if it came from one. */
export function useLiveGift(treeId: string | undefined, apply: (tree: Tree) => Promise<boolean>, removed: () => void) {
  const handlers = useRef({ apply, removed });
  handlers.current = { apply, removed };
  // read on every render: the link is noted just after the gift arrives
  const shareId = treeId && liveEnabled() ? readLive().in[treeId]?.id : undefined;

  useEffect(() => {
    if (!treeId || !shareId) return;
    let live = true, busy = false, again = false;
    // What this tab has put on screen, not stored: tabs share storage, so a stored revision would let
    // one of them mark an update as seen for all the others. Each visit starts by asking for the tree.
    let shown = 0;
    const check = async () => {
      if (!live || document.hidden) return;
      if (busy) { again = true; return; }
      busy = true;
      try {
        if (readLive().in[treeId]?.id !== shareId) return;
        const found = await fetchLive(shareId, shown);
        if (!live) return;
        if (!found) {
          setFollowed(treeId, null);
          handlers.current.removed();
        } else if (found.tree?.id === treeId && await handlers.current.apply(found.tree)) {
          shown = found.rev;
        }
      } catch (e) {
        console.warn('Could not check for an update', e); // tried again on the next ping or poll
      } finally {
        busy = false;
        if (again) { again = false; void check(); }
      }
    };
    void check();
    const unwatch = watchLive(shareId, () => void check());
    const timer = setInterval(() => void check(), LIVE_POLL_MS);
    const woke = () => void check();
    document.addEventListener('visibilitychange', woke);
    window.addEventListener('online', woke);
    return () => {
      live = false;
      unwatch();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', woke);
      window.removeEventListener('online', woke);
    };
  }, [treeId, shareId]);
}
