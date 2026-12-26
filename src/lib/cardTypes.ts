/** Built-in card types plus the ones a user made for this tree. */
import type { CardType, Lang, Tree } from '../types';

export const BUILTIN_TYPES: { id: string; icon: string; color: string; en: string; vi: string }[] = [
  { id: 'memory', icon: '📸', color: '#f5b942', en: 'Memories', vi: 'Kỷ niệm' },
  { id: 'wish', icon: '💌', color: '#e5395a', en: 'Wishes & Notes', vi: 'Lời chúc' },
  { id: 'invite', icon: '💜', color: '#b46cff', en: 'Invites', vi: 'Thiệp mời' },
];
export const MAX_CARD_TYPES = 20;
export const TYPE_ICONS = ['💖', '🌙', '🤫', '🎵', '✈️', '🍜', '🌸', '⭐', '🐱', '☕', '🎂', '🙏'];

export const isBuiltin = (id: string) => BUILTIN_TYPES.some((b) => b.id === id);

export interface ResolvedType extends CardType { custom: boolean }

export const allTypes = (tree: Pick<Tree, 'cardTypes'>, lang: Lang): ResolvedType[] => [
  ...BUILTIN_TYPES.map((b) => ({ id: b.id, icon: b.icon, color: b.color, name: b[lang], custom: false })),
  ...tree.cardTypes.map((c) => ({ ...c, custom: true })),
];

/** An unknown id (a deleted type) reads as a wish. */
export function typeOf(tree: Pick<Tree, 'cardTypes'>, id: string, lang: Lang): ResolvedType {
  const list = allTypes(tree, lang);
  return list.find((x) => x.id === id) ?? list[1];
}

export const typeColors = (tree: Pick<Tree, 'cardTypes'>): Record<string, string> =>
  Object.fromEntries(allTypes(tree, 'en').map((x) => [x.id, x.color]));

export function saveType(tree: Tree, type: CardType): Tree {
  if (tree.cardTypes.some((x) => x.id === type.id)) {
    return { ...tree, cardTypes: tree.cardTypes.map((x) => (x.id === type.id ? type : x)) };
  }
  return tree.cardTypes.length >= MAX_CARD_TYPES ? tree : { ...tree, cardTypes: [...tree.cardTypes, type] };
}

/** Cards of a deleted type are kept and move to `to`, or become wishes if that is not another type. */
export function removeType(tree: Tree, id: string, to = 'wish'): Tree {
  const target = to !== id && allTypes(tree, 'en').some((x) => x.id === to) ? to : 'wish';
  return {
    ...tree,
    cardTypes: tree.cardTypes.filter((x) => x.id !== id),
    cards: tree.cards.map((c) => (c.category === id ? { ...c, category: target } : c)),
  };
}
