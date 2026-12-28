/** The holiday a tree celebrates. Sky, falling particles and fireworks all follow from it. */
import type { Occasion } from '../types.js';

export type OccasionId = Occasion | 'noel';

interface Look {
  en: string;
  vi: string;
  icon: string;
  /** Top, middle and bottom of the sky. */
  sky: [string, string, string];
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
    en: 'Noel', vi: 'Noel', icon: '🎄', sky: ['#0b1324', '#132238', '#0d1729'], bokeh: '255,196,110',
    particles: 'snow', falling: ['#ffffff'], fireworks: [],
  },
  newyear: {
    en: 'New Year', vi: 'Năm mới', icon: '🎆', sky: ['#04050f', '#17123d', '#0a0920'], bokeh: '255,214,120',
    particles: 'confetti', falling: ['#ffd479', '#f4b942', '#fff1c1'], fireworks: ['#ffd479', '#fff1c1', '#8fd4ff', '#ff8fb3', '#c9a7ff'],
  },
  tet: {
    en: 'Tết', vi: 'Tết', icon: '🧧', sky: ['#1d0913', '#46141f', '#1a0910'], bokeh: '255,170,110',
    particles: 'petals', falling: ['#ffd23f', '#ff9ebb', '#ffc4d4'], fireworks: ['#ff5a3c', '#ffd23f', '#ff8fb3', '#fff1c1'],
  },
};

export const OCCASION_IDS = Object.keys(OCCASIONS) as OccasionId[];

export const occasionLook = (occasion?: Occasion) => OCCASIONS[occasion ?? 'noel'];

export const skyGradient = (occasion?: Occasion) => {
  const [top, middle, bottom] = occasionLook(occasion).sky;
  return `linear-gradient(180deg, ${top}, ${middle} 65%, ${bottom})`;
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
