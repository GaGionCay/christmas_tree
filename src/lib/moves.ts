import type { TreePos } from '../types';

/** One move of one card, as far as undoing it is concerned. */
export interface Move { id: string; from: TreePos; to: TreePos; via: 'drag' | 'slider'; at: number }

const LIMIT = 30;
/** Slider steps closer together than this are one move. */
const SAME_GESTURE_MS = 800;
const same = (a: TreePos, b: TreePos) => a.h === b.h && a.a === b.a;

export function recordMove(history: readonly Move[], move: Move): Move[] {
  if (same(move.from, move.to)) return [...history];
  const last = history.at(-1);
  if (last && move.via === 'slider' && last.via === 'slider' && last.id === move.id && move.at - last.at < SAME_GESTURE_MS && same(last.to, move.from)) {
    return [...history.slice(0, -1), { ...move, from: last.from }];
  }
  return [...history, move].slice(-LIMIT);
}

/** The newest moves that can still be undone: a card removed or moved by other means since is left alone. */
export function undoable(history: readonly Move[], cards: readonly { id: string; pos: TreePos }[]): Move[] {
  let end = history.length;
  while (end > 0) {
    const move = history[end - 1];
    const card = cards.find((c) => c.id === move.id);
    if (card && same(card.pos, move.to)) break;
    end--;
  }
  return history.slice(0, end);
}
