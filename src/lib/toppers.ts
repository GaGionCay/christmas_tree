/** Flat outlines of the tree toppers (in a -50…50 box), shared by the 2D tree, previews and the flat export. */
import type { Topper } from '../types';

export const TOPPERS: { id: Topper; en: string; vi: string }[] = [
  { id: 'star', en: 'Star', vi: 'Ngôi sao' },
  { id: 'snowflake', en: 'Crystal snowflake', vi: 'Bông tuyết pha lê' },
  { id: 'angel', en: 'Angel', vi: 'Thiên thần' },
  { id: 'bow', en: 'Ribbon bow', vi: 'Nơ ruy băng' },
  { id: 'moon', en: 'Crescent moon', vi: 'Trăng khuyết' },
  { id: 'bell', en: 'Mini bell', vi: 'Chuông nhỏ' },
  { id: 'heart', en: 'Heart', vi: 'Trái tim' },
  { id: 'gear', en: 'Gear', vi: 'Bánh răng' },
  { id: 'cherry', en: 'Cherry', vi: 'Quả anh đào' },
  { id: 'crystal', en: 'Crystal', vi: 'Pha lê' },
];

const arm = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  const p = (r: number, off = 0) => `${(Math.cos(a) * r - Math.sin(a) * off).toFixed(1)} ${(Math.sin(a) * r + Math.cos(a) * off).toFixed(1)}`;
  return `M${p(0, -4)}L${p(28, -4)}L${p(36, -14)}L${p(41, -9)}L${p(34, -3)}L${p(48, 0)}L${p(34, 3)}L${p(41, 9)}L${p(36, 14)}L${p(28, 4)}L${p(0, 4)}Z`;
};

export const TOPPER_PATHS: Record<Topper, string> = {
  star: 'M0-48L12-16L46-15L19 6L29 39L0 20L-29 39L-19 6L-46-15L-12-16Z',
  snowflake: [0, 60, 120, 180, 240, 300].map(arm).join(''),
  angel: 'M0-22a11 11 0 1 0 0-22a11 11 0 0 0 0 22ZM0-20L24 44H-24ZM-10-12C-30-34-50-18-44 4C-34-4-24 0-14 8ZM10-12C30-34 50-18 44 4C34-4 24 0 14 8Z',
  bow: 'M-6-6C-24-34-52-28-46-4C-42 14-20 12-6 4ZM6-6C24-34 52-28 46-4C42 14 20 12 6 4ZM-9-9H9V9H-9ZM-6 8L-26 44L-14 40L-8 48L2 10ZM6 8L26 44L14 40L8 48L-2 10Z',
  moon: 'M14-45C-22-46-46-20-44 6C-42 34-16 48 10 44C24 42 36 34 42 24C10 34-18 16-18-8C-18-26-4-40 14-45Z',
  bell: 'M0-44a7 7 0 0 1 7 8C24-30 24-8 27 10C29 22 36 26 40 30V34H-40V30C-36 26-29 22-27 10C-24-8-24-30-7-36A7 7 0 0 1 0-44ZM-9 38H9A9 9 0 0 1-9 38Z',
  gear: Array.from({ length: 32 }, (_, i) => {
    const a = (Math.floor((i + 1) / 2) / 16) * Math.PI * 2;
    const r = Math.floor(i / 2) % 2 ? 34 : 47;
    return `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  }).join('') + 'ZM0-13A13 13 0 1 0 0 13A13 13 0 1 0 0-13Z',
  cherry: 'M-20 2a22 22 0 1 0 1 0ZM22 6a20 20 0 1 0 1 0ZM-21 4C-14-22 4-38 24-46L28-40C24-26 22-10 25 8L19 9C16-8 17-22 20-34C4-26-8-12-15 6Z',
  crystal: 'M0-48L20-18L12 40L0 48L-12 40L-20-18ZM-24-2L-42 14L-30 40L-16 36ZM24-2L42 14L30 40L16 36Z',
  heart: 'M0 38C-60-2-38-52 0-20C38-52 60-2 0 38Z',
};
