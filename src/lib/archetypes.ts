/**
 * The kinds of tree, and how a theme description maps to one. Shared by the serverless function and the
 * app, so keep it free of runtime imports: the function runs it in Node.
 */
import type { Archetype, LightColor, Topper, TreeStyle } from '../types.js';

/** What the layout and builders draw: a pine silhouette, or one of the other archetypes. */
export type Silhouette = TreeStyle | Exclude<Archetype, 'classic_pine'>;

interface Info {
  en: string;
  vi: string;
  icon: string;
  /** Told to the model. */
  brief: string;
  topper: Topper;
  lighting: LightColor;
  /** `foliage` is the body: needles, metal, sponge, sugar, leaves or crystal. */
  colors: { foliage: string; lights: string; ornaments: string };
  /** Sample cards, when the model gives none. */
  starters: { en: string[]; vi: string[] };
}

export const ARCHETYPE_IDS: readonly Archetype[] = ['classic_pine', 'mechanical_gear', 'pastry_cake', 'candy_spiral', 'minimal_bonsai', 'aurora_crystal'];

export const ARCHETYPES: Record<Archetype, Info> = {
  classic_pine: {
    en: 'Classic pine', vi: 'Thông cổ điển', icon: '🎄', brief: 'a traditional fir tree', topper: 'star', lighting: 'warm',
    colors: { foliage: '#146c43', lights: '#ffc56b', ornaments: '#c8102e' },
    starters: { en: ['My wish for you'], vi: ['Lời chúc của mình'] },
  },
  mechanical_gear: {
    en: 'Gear machine', vi: 'Cơ khí bánh răng', icon: '⚙️', brief: 'stacked riveted gears and pipes: machines, robots, steampunk, engineering', topper: 'gear', lighting: 'amber',
    colors: { foliage: '#8d99a8', lights: '#ffab3d', ornaments: '#c87f4a' },
    starters: { en: ['You keep my gears turning', 'Our best repair job', 'Blueprint for next year'], vi: ['Bạn làm bánh răng tim mình quay', 'Lần tụi mình cùng sửa đồ', 'Bản vẽ cho năm tới'] },
  },
  pastry_cake: {
    en: 'Tiered cake', vi: 'Bánh kem nhiều tầng', icon: '🍰', brief: 'a tiered frosted cake: bakery, pastry, desserts, birthdays', topper: 'cherry', lighting: 'rose',
    colors: { foliage: '#c98a62', lights: '#ffc9a8', ornaments: '#d92f55' },
    starters: { en: ['You are my sweetest thing', 'The cake we shared', 'Bake with me?'], vi: ['Bạn là điều ngọt ngào nhất', 'Chiếc bánh tụi mình ăn chung', 'Làm bánh với mình nha?'] },
  },
  candy_spiral: {
    en: 'Candy swirl', vi: 'Xoáy kẹo ngọt', icon: '🍭', brief: 'a twisted peppermint cone with lollipops: candy, sweets, childhood', topper: 'bow', lighting: 'multi',
    colors: { foliage: '#c4213c', lights: '#ffd1df', ornaments: '#3fc1c9' },
    starters: { en: ['A sweet memory', 'One candy, one compliment', 'A treat I owe you'], vi: ['Một kỷ niệm ngọt ngào', 'Mỗi viên kẹo một lời khen', 'Món mình còn nợ bạn'] },
  },
  minimal_bonsai: {
    en: 'Minimal bonsai', vi: 'Bonsai tối giản', icon: '🪴', brief: 'a calm bonsai with cloud-shaped pads: minimalism, zen, nature', topper: 'moon', lighting: 'warm',
    colors: { foliage: '#4f7a4a', lights: '#ffe2ad', ornaments: '#e8a0a8' },
    starters: { en: ['A quiet moment', 'What grew this year', 'Slow morning together?'], vi: ['Một phút bình yên', 'Điều đã lớn lên trong năm', 'Sáng thong thả với mình nha?'] },
  },
  aurora_crystal: {
    en: 'Aurora crystal', vi: 'Pha lê cực quang', icon: '💎', brief: 'glowing crystal spires: aurora, ice, gems, space, magic', topper: 'crystal', lighting: 'ice',
    colors: { foliage: '#6fd8e8', lights: '#b9a4ff', ornaments: '#8dffcf' },
    starters: { en: ['You light up my sky', 'A night that sparkled', 'Chase the lights with me?'], vi: ['Bạn thắp sáng bầu trời mình', 'Đêm lấp lánh ấy', 'Đi săn cực quang với mình nha?'] },
  },
};

const KEYWORDS: [Archetype, string[]][] = [
  ['mechanical_gear', ['máy móc', 'cơ khí', 'bánh răng', 'người máy', 'gear', 'robot', 'steampunk', 'cyberpunk', 'mechanical', 'mechanic', 'machine', 'machinery', 'engineer', 'engineering', 'industrial']],
  ['pastry_cake', ['bánh ngọt', 'bánh kem', 'bánh gato', 'bánh sinh nhật', 'tiệm bánh', 'làm bánh', 'pastry', 'pastries', 'cake', 'cupcake', 'bakery', 'dessert', 'macaron']],
  ['candy_spiral', ['kẹo', 'candy', 'candies', 'lollipop', 'peppermint', 'sweets']],
  ['minimal_bonsai', ['bonsai', 'cây cảnh', 'tối giản', 'minimal', 'minimalist', 'minimalism', 'zen']],
  ['aurora_crystal', ['pha lê', 'tinh thể', 'cực quang', 'crystal', 'aurora', 'northern lights', 'gemstone']],
];

/** Removes Vietnamese accents. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

/** The archetype a theme description names first, or null. */
export function matchArchetype(text: string): Archetype | null {
  const s = text.normalize('NFC').toLowerCase();
  // only text typed without any accents is compared without them: "có khi" must not read as "cơ khí"
  const unaccented = plain(s) === s;
  let best: Archetype | null = null;
  let at = Infinity;
  for (const [id, words] of KEYWORDS) {
    for (const word of words) {
      const i = s.search(new RegExp(`(?<!\\p{L})${unaccented ? plain(word) : word}s?(?!\\p{L})`, 'u'));
      if (i >= 0 && i < at) { at = i; best = id; }
    }
  }
  return best;
}

/** “Cây thông” or “pine” asks for a pine, whatever mood the rest of the description has. */
const namesPine = (text: string) => {
  const s = text.normalize('NFC').toLowerCase();
  return /(?<!\p{L})(cây thông|pine)(?!\p{L})/u.test(s) || (plain(s) === s && /\bcay thong\b/.test(s));
};

/**
 * A specific archetype from the model wins; a missing, unknown or generic one gives way to the description.
 * A named pine stays a pine unless the description also names another shape.
 */
export function resolveArchetype(fromModel: unknown, prompt = ''): Archetype {
  const value = typeof fromModel === 'string' ? fromModel.trim().toLowerCase() : '';
  const known = ARCHETYPE_IDS.find((x) => x === value);
  const named = matchArchetype(prompt);
  if (!named && namesPine(prompt)) return 'classic_pine';
  return known && known !== 'classic_pine' ? known : named ?? 'classic_pine';
}

export const silhouetteOf = (t: { style: TreeStyle; archetype?: Archetype }): Silhouette =>
  !t.archetype || t.archetype === 'classic_pine' ? t.style : t.archetype;
