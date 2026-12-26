/** Two separate spaces: the tree I am building, and the gift tree I received. */
import type { Progress, Role, Tree } from '../types';
import { sameTree, treeStorage } from '../services/treeStorageService';
import { giftBackTree } from '../data/templates';
import { uid } from './id';

export interface Slot { tree: Tree; pristine?: boolean }
export interface Workspace { tab: Role; mine: Slot; partner: Slot | null }

/** Each space has its own slot, so putting a tree in one never touches the other. */
export function place(ws: Workspace, tree: Tree, role: Role, pristine = false): Workspace {
  const slot: Slot = { tree, pristine };
  return role === 'mine' ? { ...ws, tab: role, mine: slot } : { ...ws, tab: role, partner: slot };
}

/** Keeps what `next` is about to replace (and every received gift) in the library. */
export async function keepInLibrary(cur: Slot | null, next: Tree, role: Role, suffix: string) {
  const same = cur?.tree.id === next.id;
  const changed = !!cur && !cur.pristine && same && !sameTree(cur.tree, next);
  if (cur && !cur.pristine && (same ? changed : cur.tree.cards.length > 0)) await treeStorage.save(cur.tree, role);
  if (role === 'received' || changed) await treeStorage.importTree(next, role, suffix);
}

/** Opened cards, redemptions and RSVPs are tracked apart, even for a tree that is in both spaces. */
export const progressKey = (role: Role, id: string) => (role === 'received' ? `in:${id}` : id);

export const unopenedCount = (tree: Tree, progress?: Partial<Progress>) =>
  tree.cards.filter((c) => !progress?.opened?.includes(c.id)).length;

export function partnerLabel(partner: Tree | undefined, t: (en: string, vi: string) => string) {
  const name = partner?.fromName.trim();
  return name ? t(`${name}'s Tree`, `Cây của ${name}`) : t('Received Tree', 'Cây tặng');
}

/** In a gift, a polaroid keeps its photo off the tree until the card is opened. */
export function concealPhotos(tree: Tree, opened: string[]): Tree {
  const hidden = (c: Tree['cards'][number]) => c.shape === 'polaroid' && !!c.image && !opened.includes(c.id);
  if (!tree.cards.some(hidden)) return tree; // same object, so the 3D cards are not rebuilt
  return { ...tree, cards: tree.cards.map((c) => (hidden(c) ? { ...c, image: undefined } : c)) };
}

/** The return gift starts in My Tree with the names swapped; cards come from the template picked next. */
export const giftShell = (received: Tree, lang: 'en' | 'vi'): Tree => ({ ...giftBackTree(received, lang), cards: [] });

/** An editable copy of a collaborative gift, ready to add to and send back. */
export const copyToMine = (gift: Tree): Tree => ({
  ...gift, id: uid(), note: undefined, editMode: 'view', fromName: gift.forName, forName: gift.fromName,
});

/** Accepts a full share URL, a `#tree=` / `#share=` fragment, or a bare code. */
export function parseShareInput(text: string): { kind: 'tree' | 'share'; data: string } | null {
  const s = text.trim();
  const m = s.match(/#(tree|share)=([\w-]+)$/);
  if (m) return { kind: m[1] as 'tree' | 'share', data: m[2] };
  return /^[\w-]+$/.test(s) ? { kind: 'tree', data: s } : null;
}
