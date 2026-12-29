/** How a card hangs at Tết. Only the drawing changes: the card keeps its shape for every other occasion. */
import type { Occasion, Shape } from '../types';

/** A mini lì xì, or a thẻ lộc: the paper tag for wishes, couplets and memories. */
export type TetHang = 'lixi' | 'tag';

export const tetHang = (shape: Shape, occasion?: Occasion, boxes?: 'gift'): TetHang | undefined =>
  // a gift box asked for stays one
  occasion !== 'tet' || (boxes === 'gift' && shape === 'gift') ? undefined : shape === 'gift' || shape === 'envelope' ? 'lixi' : 'tag';
