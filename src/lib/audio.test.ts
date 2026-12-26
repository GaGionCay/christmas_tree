import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { clampTime, resolveDuration } from './audioDuration';
import { removeType } from './cardTypes';
import { moveCard } from './cards';
import { mergeTrees, sanitizeTree } from './share';
import { formatClock } from './voice';

const A = 'data:audio/webm;base64,AAAA';
const B = 'data:audio/mp4;base64,BBBB';
const withCard = (extra: object) => sanitizeTree({ ...seedTree('en'), cards: [{ id: 'c', title: 'x', ...extra }] }).cards[0];

describe('one audio per card', () => {
  it('reduces several audio items to the single active one', () => {
    expect(withCard({ audio: [A, B] }).audio).toBe(B);
    expect(withCard({ audios: [A, B] }).audio).toBe(B);
    expect(withCard({ audio: A, audios: [B] }).audio).toBe(A);
    expect(withCard({ audios: [A, 'javascript:alert(1)'] }).audio).toBe(A);
    expect(withCard({ audios: [A, B] })).not.toHaveProperty('audios');
  });

  it('keeps a length only with a usable audio and a usable number', () => {
    expect(withCard({ audio: A, durationSec: 4.2 }).durationSec).toBe(4.2);
    for (const durationSec of [Infinity, NaN, -1, 0, '4']) expect(withCard({ audio: A, durationSec }).durationSec).toBeUndefined();
    expect(withCard({ durationSec: 4 }).durationSec).toBeUndefined();
  });

  it('never pairs a merged audio with the old length', () => {
    const tree = (audio?: string, durationSec?: number) => ({ ...seedTree('en'), cards: [{ ...seedTree('en').cards[0], audio, durationSec }] });
    expect(mergeTrees(tree(A, 9), tree(B)).cards[0]).toMatchObject({ audio: B, durationSec: undefined });
    expect(mergeTrees(tree(A, 9), tree()).cards[0]).toMatchObject({ audio: A, durationSec: 9 });
  });
});

describe('duration', () => {
  it('falls back to the recorded length when the element has none', () => {
    for (const bad of [Infinity, NaN, 0]) expect(resolveDuration(bad, 7)).toBe(7);
    expect(resolveDuration(6.5, 7)).toBe(6.5);
    expect(resolveDuration(Infinity)).toBe(0);
  });

  it('clamps the position and formats bad numbers as zero', () => {
    expect([clampTime(9, 7), clampTime(-1, 7), clampTime(NaN, 7), clampTime(9, 0)]).toEqual([7, 0, 0, 9]);
    expect([formatClock(Infinity), formatClock(NaN), formatClock(65.9)]).toEqual(['00:00', '00:00', '01:05']);
  });
});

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
