import type { Card } from '../types';

/** Swaps a card with its neighbour; the positions on the tree stay with the cards. */
export function moveCard(cards: Card[], id: string, by: -1 | 1): Card[] {
  const i = cards.findIndex((c) => c.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= cards.length) return cards;
  const next = [...cards];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
