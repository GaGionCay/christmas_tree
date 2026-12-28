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

export const ARCHETYPE_IDS: readonly Archetype[] = [
  'classic_pine', 'mechanical_gear', 'pastry_cake', 'candy_spiral', 'minimal_bonsai', 'aurora_crystal',
  'snowman', 'snow_globe', 'gingerbread_house', 'sakura_lantern', 'gift_tower', 'blossom_tet',
];

/** Peach blossom; a Tết tree without a chosen colour is yellow apricot blossom (mai). */
export const PEACH_PINK = '#e8789c';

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
  snowman: {
    en: 'Snowman', vi: 'Người tuyết', icon: '⛄', brief: 'a snowman of three snowballs with a scarf and hat (người tuyết, 3 cục tuyết)', topper: 'snowflake', lighting: 'ice',
    colors: { foliage: '#bcc8da', lights: '#9fd4ff', ornaments: '#c8323f' },
    starters: { en: ['You melt my heart', 'Our first snow day', 'Build a snowman with me?'], vi: ['Bạn làm tim mình tan chảy', 'Ngày tuyết đầu tiên của tụi mình', 'Đắp người tuyết với mình nha?'] },
  },
  snow_globe: {
    en: 'Snow globe', vi: 'Quả cầu tuyết', icon: '🔮', brief: 'a glass snow globe with a tiny winter scene inside (quả cầu tuyết)', topper: 'snowflake', lighting: 'ice',
    colors: { foliage: '#7a4a2e', lights: '#cfe6ff', ornaments: '#d8a63a' },
    starters: { en: ['My little world is you', 'A moment I would keep under glass', 'Watch the snow with me?'], vi: ['Thế giới nhỏ của mình là bạn', 'Khoảnh khắc mình muốn giữ mãi', 'Ngắm tuyết với mình nha?'] },
  },
  gingerbread_house: {
    en: 'Gingerbread house', vi: 'Nhà bánh gừng', icon: '🏠', brief: 'a frosted gingerbread house with warm windows: home, family, cosiness (nhà bánh gừng, ngôi nhà)', topper: 'bell', lighting: 'warm',
    colors: { foliage: '#a2602f', lights: '#ffc56b', ornaments: '#c8323f' },
    starters: { en: ['Home is where you are', 'The warmest evening we had', 'Bake cookies at mine?'], vi: ['Có bạn là có nhà', 'Buổi tối ấm nhất của tụi mình', 'Qua nhà mình nướng bánh nha?'] },
  },
  sakura_lantern: {
    en: 'Sakura lanterns', vi: 'Hoa anh đào & đèn lồng', icon: '🌸', brief: 'a cherry blossom tree hung with glowing lanterns: love, anniversary, birthday (hoa anh đào, đèn lồng)', topper: 'heart', lighting: 'rose',
    colors: { foliage: '#d9849f', lights: '#ffc9a8', ornaments: '#d8485c' },
    starters: { en: ['You make every season spring', 'The day we began', 'Walk under the blossoms with me?'], vi: ['Có bạn mùa nào cũng là xuân', 'Ngày tụi mình bắt đầu', 'Dạo dưới hoa với mình nha?'] },
  },
  gift_tower: {
    en: 'Gift tower', vi: 'Tháp quà', icon: '🎁', brief: 'a leaning tower of wrapped presents with bows: gifts, surprises, celebrations (tháp quà, chồng hộp quà)', topper: 'bow', lighting: 'multi',
    colors: { foliage: '#b8324a', lights: '#ffd28a', ornaments: '#2f9e8f' },
    starters: { en: ['One gift for every reason', 'The best present was you', 'Unwrap a day with me?'], vi: ['Mỗi món quà một lý do', 'Món quà tuyệt nhất là bạn', 'Cùng mở một ngày vui nha?'] },
  },
  blossom_tet: {
    en: 'Tết blossom', vi: 'Mai & đào Tết', icon: '🌼', brief: 'a Tết blossom tree in a glazed pot with red lanterns, yellow apricot blossom (hoa mai) or pink peach blossom (hoa đào), for Lunar New Year', topper: 'star', lighting: 'warm',
    colors: { foliage: '#f2b707', lights: '#ffd28a', ornaments: '#c8202e' },
    starters: { en: ['May your year bloom', 'Our Tết together', 'Visit my family this Tết?'], vi: ['Chúc năm mới nở hoa', 'Cái Tết của tụi mình', 'Tết này qua nhà mình nha?'] },
  },
};

const KEYWORDS: [Archetype, string[]][] = [
  ['mechanical_gear', ['máy móc', 'cơ khí', 'bánh răng', 'người máy', 'gear', 'robot', 'steampunk', 'cyberpunk', 'mechanical', 'mechanic', 'machine', 'machinery', 'engineer', 'engineering', 'industrial']],
  ['pastry_cake', ['bánh ngọt', 'bánh kem', 'bánh gato', 'bánh sinh nhật', 'tiệm bánh', 'làm bánh', 'pastry', 'pastries', 'cake', 'cupcake', 'bakery', 'dessert', 'macaron']],
  ['candy_spiral', ['kẹo', 'candy', 'candies', 'lollipop', 'peppermint', 'sweets']],
  ['minimal_bonsai', ['bonsai', 'cây cảnh']],
  ['aurora_crystal', ['pha lê', 'tinh thể', 'cực quang', 'crystal', 'aurora', 'northern lights', 'gemstone']],
  ['snowman', ['người tuyết', 'snowman', 'snowmen', '3 cục tuyết', 'ba cục tuyết']],
  ['snow_globe', ['quả cầu tuyết', 'cầu tuyết', 'snow globe', 'snowglobe', 'snow-globe']],
  ['gingerbread_house', ['nhà bánh gừng', 'gingerbread', 'ngôi nhà']],
  ['sakura_lantern', ['hoa anh đào', 'sakura', 'cherry blossom', 'đèn lồng', 'lantern']],
  // “tặng chồng hộp quà” is a present for a husband, not a stack of them
  ['gift_tower', ['tháp quà', '(?<!(?:tặng|cho) )chồng hộp quà', 'gift tower', 'tower of gifts']],
  ['blossom_tet', ['hoa mai', 'hoa đào', 'cây mai', 'cây đào', 'cành đào', 'nhành mai', 'mai vàng', 'đào phai', 'apricot blossom', 'peach blossom']],
];

/** Words for a mood rather than a shape: they count only when no shape is named. */
const MOODS: typeof KEYWORDS = [['minimal_bonsai', ['tối giản', 'minimal', 'minimalist', 'minimalism', 'zen']]];

/** Shapes that are concrete objects: naming one outweighs whatever the model picked. */
const OBJECTS: readonly Archetype[] = ['snowman', 'snow_globe', 'gingerbread_house', 'sakura_lantern', 'gift_tower', 'blossom_tet'];

/** Removes Vietnamese accents. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

/** The archetype a theme description names first, or null. */
export function matchArchetype(text: string): Archetype | null {
  const s = text.normalize('NFC').toLowerCase();
  // only text typed without any accents is compared without them: "có khi" must not read as "cơ khí"
  const unaccented = plain(s) === s;
  const first = (table: typeof KEYWORDS) => {
    let best: Archetype | null = null;
    let at = Infinity;
    for (const [id, words] of table) {
      for (const word of words) {
        const i = s.search(new RegExp(`(?<!\\p{L})${unaccented ? plain(word) : word}s?(?!\\p{L})`, 'u'));
        if (i >= 0 && i < at) { at = i; best = id; }
      }
    }
    return best;
  };
  return first(KEYWORDS) ?? first(MOODS);
}

/** “Cây thông” or “pine” asks for a pine, whatever mood the rest of the description has. */
const namesPine = (text: string) => {
  const s = text.normalize('NFC').toLowerCase();
  return /(?<!\p{L})(cây thông|pine)(?!\p{L})/u.test(s) || (plain(s) === s && /\bcay thong\b/.test(s));
};

/**
 * An object the description names (snowman, gift tower…) wins. Otherwise a specific archetype from the model
 * does, and a missing, unknown or generic one gives way to the description.
 * A named pine stays a pine unless the description also names another shape.
 * A Tết theme that asks for no tree in particular gets the blossom tree.
 */
export function resolveArchetype(fromModel: unknown, prompt = '', tet = false): Archetype {
  const found = pickArchetype(fromModel, prompt);
  if (!tet || !prompt || namesPine(prompt)) return found;
  // lanterns alone point to the sakura, but at Tết they hang on mai and đào
  const sakura = /anh đào|anh dao|sakura|cherry/i.test(prompt.normalize('NFC'));
  return found === 'classic_pine' || (found === 'sakura_lantern' && !sakura) ? 'blossom_tet' : found;
}

function pickArchetype(fromModel: unknown, prompt: string): Archetype {
  const value = typeof fromModel === 'string' ? fromModel.trim().toLowerCase() : '';
  const known = ARCHETYPE_IDS.find((x) => x === value);
  const named = matchArchetype(prompt);
  if (!named && namesPine(prompt)) return 'classic_pine';
  if (named && OBJECTS.includes(named)) return named;
  return known && known !== 'classic_pine' ? known : named ?? 'classic_pine';
}

export const silhouetteOf = (t: { style: TreeStyle; archetype?: Archetype }): Silhouette =>
  !t.archetype || t.archetype === 'classic_pine' ? t.style : t.archetype;
