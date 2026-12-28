/** The holiday a tree celebrates. Sky, falling particles and fireworks all follow from it. */
import type { Occasion } from '../types';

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
