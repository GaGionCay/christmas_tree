import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { removeType } from './cardTypes';
import { moveCard } from './cards';

describe('card order and types', () => {
  it('moves a card one place and stops at the ends', () => {
    const { cards } = seedTree('en');
    const [first, second] = cards;
    expect(moveCard(cards, first.id, 1).slice(0, 2)).toEqual([second, first]);
    expect(moveCard(cards, first.id, -1)).toBe(cards);
  });

  it('moves cards of a deleted type to the chosen one, never to a missing one', () => {
    const base = seedTree('en');
    const tree = { ...base, cardTypes: [{ id: 't1', name: 'n', color: '#000000', icon: 'x' }], cards: [{ ...base.cards[0], category: 't1' }] };
    expect(removeType(tree, 't1', 'memory').cards[0].category).toBe('memory');
    expect(removeType(tree, 't1', 't1').cards[0].category).toBe('wish');
    expect(removeType(tree, 't1', 'gone').cards[0].category).toBe('wish');
  });
});
