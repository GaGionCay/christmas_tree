/** Reads a gift out of the address bar, and says what is wrong when it cannot. */
import type { Tree } from '../types';
import { decodeTree } from './share';
import { treeStorage } from '../services/treeStorageService';

export type LinkError = 'damaged' | 'too-large' | 'newer' | 'gone' | 'unreachable' | 'no-cloud';

/** Anything that starts like a share link counts, so a mangled one is reported instead of ignored. */
export const isShareHash = (hash: string) => /^#(tree|share)=/.test(hash);

function reason(e: unknown, kind: 'tree' | 'share'): LinkError {
  const m = e instanceof Error ? e.message : String(e);
  if (/too large/i.test(m)) return 'too-large';
  if (/newer version/i.test(m)) return 'newer';
  if (kind === 'tree') return 'damaged';
  if (/No cloud storage/.test(m)) return 'no-cloud';
  if (/HTTP (404|410)/.test(m)) return 'gone';
  return /Not a MerryConnect/.test(m) ? 'damaged' : 'unreachable';
}

export async function readShareHash(hash: string): Promise<{ tree: Tree } | { error: LinkError } | null> {
  if (!isShareHash(hash)) return null;
  const kind = hash.startsWith('#tree=') ? 'tree' : 'share';
  const data = hash.slice(hash.indexOf('=') + 1);
  if (!/^[\w-]+$/.test(data)) return { error: 'damaged' };
  try {
    return { tree: kind === 'tree' ? await decodeTree(data) : await treeStorage.fetchShared(data) };
  } catch (e) {
    return { error: reason(e, kind) };
  }
}
