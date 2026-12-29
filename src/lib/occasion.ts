/** The holiday a tree celebrates. Sky, falling particles and fireworks all follow from it. */
import type { Occasion } from '../types.js';

export type OccasionId = Occasion | 'noel';

interface Look {
  en: string;
  vi: string;
  icon: string;
  /** The sky from the top down to the horizon, in even steps. */
  sky: string[];
  /** Colours of the far-off fireworks, where they differ from the near ones. */
  distant?: string[];
  /** Light from the sky, and light bounced up from the ground. */
  light: [string, string];
  /** What stands behind the tree. Colours of the far scenery. */
  scenery: { style: 'village' | 'festival'; ground: string; walls: string[]; roof: string; trim: string; mountains: string[]; lanterns: string[]; haze?: [string, number, number] };
  /** The soft lights low in the 3D sky, as "r,g,b". */
  bokeh: string;
  particles: 'snow' | 'confetti' | 'petals';
  /** Colours of the falling particles. */
  falling: string[];
  /** Colours of the fireworks; an occasion without any has none. */
  fireworks: string[];
}

export const OCCASIONS: Record<OccasionId, Look> = {
  noel: {
    en: 'Noel', vi: 'Noel', icon: '🎄', sky: ['#6b66a6', '#b98dbd', '#f8c3a8'], bokeh: '255,214,184',
    light: ['#d9c2ff', '#ffb58c'],
    scenery: { style: 'village', ground: '#e2d6ee', walls: ['#c98f86', '#a98ab4', '#d6a27c'], roof: '#6d5282', trim: '#f4edfb', mountains: ['#b79ac6', '#c9a3bd'], lanterns: ['#ffab66', '#ff9380', '#ffc272'], haze: ['#e6bcc4', 27, 74] },
    particles: 'snow', falling: ['#ffffff'], fireworks: [],
  },
  newyear: {
    en: 'New Year', vi: 'Năm mới', icon: '🎆', sky: ['#0b0926', '#201650', '#442468', '#7a3d7c', '#b96a80'], bokeh: '255,214,120',
    light: ['#c4bcff', '#ffa85c'],
    scenery: { style: 'festival', ground: '#9c86ae', walls: ['#7a5c8c', '#4e3a70', '#8a5a6e'], roof: '#2a2448', trim: '#f0bd55', mountains: ['#2e2358', '#46306c'], lanterns: ['#ffb648', '#ffd070', '#ff8a5a'], haze: ['#80497a', 28, 74] },
    distant: ['#ffd98a', '#ffe9b8', '#ffb46a'],
    particles: 'confetti', falling: ['#ffd479', '#f4b942', '#fff1c1'], fireworks: ['#ffd479', '#fff1c1', '#8fd4ff', '#ff8fb3', '#c9a7ff'],
  },
  tet: {
    en: 'Tết', vi: 'Tết', icon: '🧧', sky: ['#1f1a44', '#46295c', '#7a4470', '#c56f7a', '#f6b491'], bokeh: '255,200,150',
    light: ['#ffd0dc', '#ffb46a'],
    scenery: { style: 'festival', ground: '#d5aebd', walls: ['#9a5560', '#7e4566', '#a86454'], roof: '#44294c', trim: '#e3ae58', mountains: ['#62396a', '#80496f'], lanterns: ['#ff7a48', '#ffb03a', '#ff9a6a'], haze: ['#e09a8c', 28, 74] },
    distant: ['#ffd98a', '#ff9d85', '#9fe3d6'],
    particles: 'petals', falling: ['#ffd23f', '#ff9ebb', '#ffc4d4'], fireworks: ['#ff5a3c', '#ffd23f', '#ff8fb3', '#fff1c1'],
  },
};

export const OCCASION_IDS = Object.keys(OCCASIONS) as OccasionId[];

export const occasionLook = (occasion?: Occasion) => OCCASIONS[occasion ?? 'noel'];

/** The page behind the 3D stage, with its horizon and ground where the scene has them, so no seam shows. */
export const skyGradient = (occasion?: Occasion) => {
  const { sky, scenery } = occasionLook(occasion);
  const stops = sky.map((c, i) => `${c} ${Math.round((i / (sky.length - 1)) * 43)}%`);
  return `linear-gradient(180deg, ${stops.join(', ')}, ${scenery.ground} 52%)`;
};

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

// a holiday called by name outranks one that is only hinted at
const LUNAR = ['tết', 'tet', 'lunar new year', 'chinese new year'];
const LUNAR_HINTS = ['lì xì', 'thẻ lộc', 'hoa mai', 'hoa đào', 'cây mai', 'cây đào', 'cành đào', 'mai vàng', 'apricot blossom', 'peach blossom', 'cherry blossom', 'anh đào', 'bánh chưng', 'bánh tét'];
const CHRISTMAS_HINTS = ['người tuyết', 'snowman', 'snow man', 'santa', 'cây thông', 'pine tree', 'reindeer', 'tuần lộc'];
const SOLAR = ['tết tây', 'tết dương lịch'];
const NEW_YEAR = ['giao thừa', 'countdown', 'new year', "new year's", 'new years'];
const CHRISTMAS = ['noel', 'giáng sinh', 'christmas', 'xmas'];
/** Festivals that are called Tết but are neither new year. */
const OTHER_TET = /(?<!\p{L})t[ếe]t (trung thu|thi[ếe]u nhi|đoan ng[ọo]|doan ngo)/gu;

/**
 * The holiday of a generated theme. One the description names wins; then what it hints at (a snowman means
 * Noel, bánh chưng means Tết); then the model's choice. Undefined when nothing points to a holiday, so
 * applying it changes none.
 */
export function resolveOccasion(fromModel: unknown, prompt = ''): OccasionId | undefined {
  const model = OCCASION_IDS.find((id) => id === (typeof fromModel === 'string' ? fromModel.trim().toLowerCase() : ''));
  let s = prompt.normalize('NFC').toLowerCase().replace(OTHER_TET, ' ');
  // as for tree kinds: accents are only ignored in text typed without any
  const unaccented = plain(s) === s;
  const pattern = (word: string) => new RegExp(`(?<!\\p{L})${unaccented ? plain(word) : word}(?!\\p{L})`, 'gu');
  const named = (words: string[]) => words.some((w) => pattern(w).test(s));

  const solar = named(SOLAR);
  for (const word of SOLAR) s = s.replace(pattern(word), ' ');
  if (named(LUNAR)) return 'tet';
  if (solar) return 'newyear';
  if (named(CHRISTMAS)) return 'noel';
  // "giao thừa" is also Tết's own midnight, so the model may say which
  if (named(NEW_YEAR)) return model === 'tet' ? 'tet' : 'newyear';
  if (named(LUNAR_HINTS)) return 'tet';
  if (named(CHRISTMAS_HINTS)) return 'noel';
  if (model === 'newyear' || model === 'tet') return model;
  // a saved template is read again without its description
  return model === 'noel' && !prompt ? 'noel' : undefined;
}

/** The holiday a description asks for, when it is not the one the tree is in. Keywords only, no model. */
export function themeMismatch(prompt: string, current?: Occasion): OccasionId | undefined {
  const asked = resolveOccasion(undefined, prompt);
  return asked && asked !== (current ?? 'noel') ? asked : undefined;
}
