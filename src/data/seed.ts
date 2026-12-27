import type { Card, Lang, Tree } from '../types';
import { uid } from '../lib/id';

type Text = { title: string; message: string };

function card(
  id: string, category: Card['category'], shape: Card['shape'], h: number, a: number,
  en: Text, vi: Text, image?: string,
): Card {
  return { id, category, shape, from: 'Anh', date: '', image, pos: { h, a }, ...vi, alt: { en, vi } };
}

export function seedTree(lang: Lang): Tree {
  const cards = [
    card('lh-m1', 'memory', 'star', 0.6, -0.3,
      { title: '3 days in Da Nang', message: 'We spent 3 days in Da Nang, and they were some of my happiest days there.' },
      { title: 'Đà Nẵng 3 ngày', message: 'Tụi mình đi chơi Đà Nẵng 3 ngày, đó là một trong những ngày vui của anh khi ở Đà Nẵng' },
      'bundled:da-nang'),
    card('lh-m2', 'memory', 'envelope', 0.32, 0.65,
      { title: 'Ban Co Peak', message: 'I took you up to Ban Co Peak and you opened the door. That one really scared me haha' },
      { title: 'Đỉnh Bàn Cờ', message: 'Anh chở em đi chơi đỉnh Bàn Cờ và em mở cửa, pha đó anh khá là hoảng haha' }),
    card('lh-m3', 'memory', 'ornament', 0.1, -0.55,
      { title: 'Da Nang airport', message: 'We hugged goodbye at the Da Nang domestic terminal. I did not think I would get to meet this person next time.' },
      { title: 'Sân bay Đà Nẵng', message: 'Tụi mình ôm nhau tạm biệt ở sân bay quốc nội Đà Nẵng, anh không nghĩ là mình sẽ có thể gặp người này lần tới.' }),
    card('lh-w1', 'wish', 'ornament', 0.7, 0.55,
      { title: 'A warm Christmas', message: 'This Christmas I wish you a warm season with your loved ones, your family, and me <3' },
      { title: 'Giáng sinh ấm áp', message: 'Giáng sinh này anh chúc em bé có một mùa giáng sinh ấm áp bên người thân, gia đình và anh ❤️' }),
    card('lh-w2', 'wish', 'envelope', 0.38, -0.75,
      { title: 'A wish for you', message: 'I wish you a warm and sincere love, one that heals you after the hurt.' },
      { title: 'Chúc em bé', message: 'Chúc em bé có một tình yêu ấm áp, healing em bé sau những tổn thương và chân thành' }),
    card('lh-v1', 'wish', 'gift', 0.14, 0.35,
      { title: 'Movie date', message: 'Let’s go to the movies: you pick the film, I get the tickets and popcorn!' },
      { title: 'Đi coi phim', message: 'Đi coi phim cùng nhau nhé — em chọn phim anh lo vé & bắp nước!' }),
    card('lh-v2', 'wish', 'star', 0.46, 0.15,
      { title: 'Tiny date', message: 'A date at Tiny, together.' },
      { title: 'Đi Tiny', message: 'Một buổi hẹn ở Tiny cùng nhau.' }),
    card('lh-v3', 'wish', 'gift', 0.24, -1.45,
      { title: 'Hotpot', message: 'A cozy hotpot dinner together.' },
      { title: 'Hotpot', message: 'Đi ăn lẩu (Hotpot) ấm áp cùng nhau.' }),
    card('lh-v4', 'wish', 'envelope', 0.22, 1.35,
      { title: 'Walking', message: 'A walk together to catch the breeze and talk.' },
      { title: 'Walking', message: 'Cùng nhau đi dạo (Walking) hóng gió và tâm sự.' }),
  ];
  return {
    version: 2,
    id: uid(),
    decor: ['baubles'],
    editMode: 'view',
    title: lang === 'vi' ? 'Cây Noel của tụi mình' : 'Our Christmas Tree',
    forName: 'Em bé',
    fromName: 'Anh',
    archetype: 'classic_pine',
    style: 'pine',
    palette: 'classic',
    lights: 'warm',
    topper: 'star',
    cardTypes: [],
    finaleMessage:
      lang === 'vi'
        ? 'Cảm ơn em bé đã mở hết những điều anh treo lên cây. Giáng sinh vui vẻ nha, năm sau mình lại hẹn nhau dưới cái cây này. ❤'
        : 'Thank you for opening everything I hung on this tree. Merry Christmas, and meet me under it again next year. ❤',
    cards,
  };
}

const OLD_SAMPLE_IDS = ['m1', 'm2', 'w1', 'w2', 'v1', 'v2', 'v3', 'v4', 'v5'];

/**
 * A browser that still holds the previous sample tree, with no card edited or added, gets the
 * new cards. Style and any renamed fields are kept.
 */
export function upgradeSample(stored: Tree, lang: Lang): Tree {
  const untouched = stored.cards.length > 0 && stored.cards.every((c) => c.alt && OLD_SAMPLE_IDS.includes(c.id));
  if (!untouched) return stored;
  const next = seedTree(lang);
  const oldFinale = /^(Một năm nữa bên nhau|Another year together)/.test(stored.finaleMessage);
  return {
    ...stored,
    id: next.id,
    cards: next.cards,
    title: stored.title === 'Our Christmas Tree' ? next.title : stored.title,
    fromName: stored.fromName === 'Clara' ? next.fromName : stored.fromName,
    forName: stored.forName === 'Minh' ? next.forName : stored.forName,
    finaleMessage: oldFinale ? next.finaleMessage : stored.finaleMessage,
  };
}
