/** The six gift boxes under the tree: what is inside each, and the builder's changes to it. */
import type { GiftBox, Surprise, Tree } from '../types';

export const GIFT_SLOTS = 6;
export const MAX_GIFT_LABEL = 30;
export const MAX_GIFT_NOTE = 200;

/** `icon` flies out of the box; `title` and `message` are [English, Vietnamese]. */
export const SURPRISES: Record<Surprise, { icon: string; color: string; name: [string, string]; title: [string, string]; message: [string, string] }> = {
  heart: {
    icon: '❤️', color: '#ff6b8a', name: ['Heart', 'Trái tim'],
    title: ['A heart for you', 'Một trái tim gửi bạn'], message: ['Someone is thinking of you, very much.', 'Có người đang nhớ bạn nhiều lắm.'],
  },
  star: {
    icon: '⭐', color: '#ffd479', name: ['Star', 'Ngôi sao'],
    title: ['A lucky star', 'Một ngôi sao may mắn'], message: ['Make a wish before it fades.', 'Ước một điều trước khi sao tắt nhé.'],
  },
  snowflake: {
    icon: '❄️', color: '#bfe3ff', name: ['Snowflake', 'Bông tuyết'],
    title: ['The first snowflake', 'Bông tuyết đầu mùa'], message: ['May your winter be calm and warm inside.', 'Chúc bạn một mùa đông bình yên và ấm áp.'],
  },
  sparkle: {
    icon: '✨', color: '#c9a7ff', name: ['Fireworks', 'Pháo hoa lấp lánh'],
    title: ['Fireworks!', 'Pháo hoa lấp lánh!'], message: ['Here is to everything bright ahead.', 'Mừng những điều rực rỡ đang chờ phía trước.'],
  },
};
export const SURPRISE_IDS = Object.keys(SURPRISES) as Surprise[];

const defaultSurprise = (slot: number) => SURPRISE_IDS[slot % SURPRISE_IDS.length];

export const giftAt = (tree: Pick<Tree, 'gifts'>, slot: number): GiftBox =>
  tree.gifts?.find((g) => g.slot === slot) ?? { slot, surprise: defaultSurprise(slot) };

/** A box back at its defaults is not stored, so an untouched tree stays the same as before. */
export function setGift(tree: Tree, box: GiftBox): Tree {
  const rest = (tree.gifts ?? []).filter((g) => g.slot !== box.slot);
  const custom = box.surprise !== defaultSurprise(box.slot) || !!box.label || !!box.note || !!box.color || !!box.ribbon;
  const gifts = (custom ? [...rest, box] : rest).sort((a, b) => a.slot - b.slot);
  return { ...tree, gifts: gifts.length ? gifts : undefined };
}

export type NewGift = Omit<GiftBox, 'slot'>;
const DETAILS = ['label', 'note', 'color', 'ribbon'] as const;

/**
 * Puts a template's boxes under the tree. A box already there with the wanted surprise and details counts,
 * so applying twice adds nothing. The rest go into boxes nobody has customised; when none is left, they are dropped.
 */
export function placeGifts(tree: Tree, wanted: NewGift[]): Tree {
  const slots = Array.from({ length: GIFT_SLOTS }, (_, i) => i);
  const claimed = new Set<number>();
  const found = new Set<NewGift>();
  const detail = (g: NewGift) => DETAILS.filter((k) => g[k]).length;
  // the most detailed first, so a plain box does not take the match of a detailed one
  for (const want of [...wanted].sort((a, b) => detail(b) - detail(a))) {
    const slot = slots.find((i) => {
      const box = giftAt(tree, i);
      return !claimed.has(i) && box.surprise === want.surprise && DETAILS.every((k) => !want[k] || box[k] === want[k]);
    });
    if (slot === undefined) continue;
    claimed.add(slot);
    found.add(want);
  }
  return wanted.filter((g) => !found.has(g)).reduce((x, want) => {
    const free = slots.filter((i) => !claimed.has(i) && !x.gifts?.some((g) => g.slot === i));
    const slot = free.find((i) => defaultSurprise(i) === want.surprise) ?? free[0];
    if (slot === undefined) return x;
    claimed.add(slot);
    return setGift(x, { ...want, slot });
  }, tree);
}
