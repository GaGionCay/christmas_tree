/** The holiday a tree celebrates. Sky, falling particles and fireworks all follow from it. */
import type { Occasion } from '../types.js';

export type OccasionId = Occasion | 'noel';

interface Look {
  en: string;
  vi: string;
  icon: string;
  /** The sky from the top down to the horizon. */
  sky: [string, string, string];
  /** Light from the sky, and light bounced up from the ground. */
  light: [string, string];
  /** What stands behind the tree. Colours of the far scenery. */
  scenery: { style: 'village' | 'festival'; ground: string; walls: string[]; roof: string; trim: string; mountains: string[]; lanterns: string[] };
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
    scenery: { style: 'village', ground: '#e2d6ee', walls: ['#c98f86', '#a98ab4', '#d6a27c'], roof: '#6d5282', trim: '#f4edfb', mountains: ['#b79ac6', '#c9a3bd'], lanterns: ['#ffab66', '#ff9380', '#ffc272'] },
    particles: 'snow', falling: ['#ffffff'], fireworks: [],
  },
  newyear: {
    en: 'New Year', vi: 'Năm mới', icon: '🎆', sky: ['#05061a', '#1d1650', '#6a3a72'], bokeh: '255,214,120',
    light: ['#9fb0ff', '#6a3a2a'],
    scenery: { style: 'festival', ground: '#43305e', walls: ['#3d2c5c', '#4a3468'], roof: '#1c1436', trim: '#c89a3c', mountains: ['#372a63', '#4a3270'], lanterns: ['#ffc25a', '#ff7a5a', '#ffd98a'] },
    particles: 'confetti', falling: ['#ffd479', '#f4b942', '#fff1c1'], fireworks: ['#ffd479', '#fff1c1', '#8fd4ff', '#ff8fb3', '#c9a7ff'],
  },
  tet: {
    en: 'Tết', vi: 'Tết', icon: '🧧', sky: ['#2b1846', '#71386c', '#df8e88'], bokeh: '255,196,140',
    light: ['#ffc4d8', '#ffb050'],
    scenery: { style: 'festival', ground: '#b47f9c', walls: ['#7d3f5c', '#6c3660', '#8e4a58'], roof: '#3c1c42', trim: '#d99a48', mountains: ['#75457a', '#98587f'], lanterns: ['#ff5a3c', '#ffb03a', '#ff7a5a'] },
    particles: 'petals', falling: ['#ffd23f', '#ff9ebb', '#ffc4d4'], fireworks: ['#ff5a3c', '#ffd23f', '#ff8fb3', '#fff1c1'],
  },
};

export const OCCASION_IDS = Object.keys(OCCASIONS) as OccasionId[];

export const occasionLook = (occasion?: Occasion) => OCCASIONS[occasion ?? 'noel'];

/** The page behind the 3D stage, with its horizon and ground where the scene has them, so no seam shows. */
export const skyGradient = (occasion?: Occasion) => {
  const { sky: [top, middle, horizon], scenery } = occasionLook(occasion);
  return `linear-gradient(180deg, ${top}, ${middle} 22%, ${horizon} 43%, ${scenery.ground} 52%)`;
};

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

const LUNAR = ['tết', 'tet', 'lì xì', 'thẻ lộc', 'hoa mai', 'hoa đào', 'cây mai', 'cây đào', 'cành đào', 'mai vàng', 'lunar new year', 'chinese new year', 'apricot blossom', 'peach blossom'];
const SOLAR = ['tết tây', 'tết dương lịch'];
const NEW_YEAR = ['giao thừa', 'countdown', 'new year', "new year's", 'new years'];
const CHRISTMAS = ['noel', 'giáng sinh', 'christmas', 'xmas'];
/** Festivals that are called Tết but are neither new year. */
const OTHER_TET = /(?<!\p{L})t[ếe]t (trung thu|thi[ếe]u nhi|đoan ng[ọo]|doan ngo)/gu;

/**
 * The holiday of a generated theme. Words for Tết outrank the model; then a new year the model names; then
 * what the description says. Undefined when nothing names a holiday, so applying it changes none.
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
  if (model === 'newyear' || model === 'tet') return model;
  if (solar) return 'newyear';
  if (named(CHRISTMAS)) return 'noel';
  if (named(NEW_YEAR)) return 'newyear';
  // a saved template is read again without its description
  return model === 'noel' && !prompt ? 'noel' : undefined;
}
