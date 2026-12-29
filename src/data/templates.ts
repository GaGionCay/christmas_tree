import type { Card, CardType, Category, Lang, Shape, Tree, TreeColors } from '../types.js';
import { freeSpot } from '../lib/layout.js';
import { PEACH_PINK, silhouetteOf } from '../lib/archetypes.js';
import { uid } from '../lib/id.js';
import { saveType } from '../lib/cardTypes.js';
import { placeGifts, standGifts, type NewGift } from '../lib/gifts.js';

type Pair = [en: string, vi: string];
/** Without `from`, a starter card is signed by the tree's builder. */
interface Starter { category: Category; shape: Shape; title: Pair; message: Pair; slots?: Pair[]; from?: string }

export interface Template {
  id: string;
  name: Pair;
  blurb: Pair;
  /** A template without an archetype makes a classic pine. */
  look: Pick<Tree, 'style' | 'palette' | 'lights' | 'topper' | 'decor'> & Partial<Pick<Tree, 'archetype' | 'occasion'>>;
  /** A template that says nothing about the occasion (generated ones) leaves the tree's as it is. */
  keepsOccasion?: boolean;
  /** Exact colours (generated templates); they win over the presets. */
  colors?: TreeColors;
  /** How memory cards hang in this theme. */
  memoryShape: Shape;
  starters: Starter[];
  /** A title for the tree; it never replaces one the user wrote. */
  title?: string;
  /** Card types the starters need. */
  cardTypes?: CardType[];
  /** The starters were asked for by name, so applying the style hangs them too. */
  addsCards?: boolean;
  /** Gift boxes to put under the tree. */
  /** The prompt said how many boxes: these, and no others, stand under the tree. */
  onlyGifts?: boolean;
  /** See `Tree.boxes`. */
  boxes?: 'gift';
  giftBoxes?: NewGift[];
}

/** A tree takes 60 cards: a link or file keeps no more. */
const MAX_CARDS = 60;

const card = (category: 'memory' | 'wish', shape: Shape, title: Pair, message: Pair): Starter => ({ category, shape, title, message });
const date = (title: Pair, message: Pair, ...slots: Pair[]): Starter => ({ category: 'invite', shape: 'envelope', title, message, slots });

const memory = (shape: Shape, en: string, vi: string): Starter => ({
  category: 'memory', shape, title: [en, vi],
  message: ['Add a photo and tell the story of this moment…', 'Thêm ảnh và kể câu chuyện của khoảnh khắc này…'],
});
const wish: Starter = {
  category: 'wish', shape: 'envelope', title: ['My wish for you', 'Lời chúc của mình'],
  message: ['Write what you want them to hear this Christmas…', 'Viết điều bạn muốn người ấy nghe trong mùa Giáng sinh này…'],
};
const note = (shape: Shape, en: string, vi: string): Starter => ({
  category: 'wish', shape, title: [en, vi],
  message: ['Write a little love note…', 'Viết vài lời yêu thương…'],
});
const invite: Starter = {
  category: 'invite', shape: 'envelope', title: ['Will you go out with me?', 'Đi hẹn hò với mình nha?'],
  message: ['Tell them where you are taking them…', 'Kể người ấy nghe bạn sẽ dẫn đi đâu…'],
  slots: [['Saturday evening', 'Tối thứ Bảy'], ['Sunday afternoon', 'Chiều Chủ nhật']],
};

export const TEMPLATES: Template[] = [
  {
    id: 'classic',
    name: ['Classic Warm', 'Cổ điển ấm áp'],
    blurb: ['Pine, golden lights, crimson & gold', 'Thông xanh, đèn vàng, đỏ & vàng kim'],
    look: { style: 'pine', palette: 'classic', lights: 'warm', topper: 'star', decor: ['baubles', 'gifts'] },
    memoryShape: 'star',
    starters: [memory('star', 'Our favourite memory', 'Kỷ niệm yêu thích'), wish, note('gift', 'Why I love you', 'Vì sao mình thương bạn')],
  },
  {
    id: 'frosted',
    name: ['Frosted Minimalist', 'Tuyết trắng tối giản'],
    blurb: ['Snow, silver-white, soft blue glow', 'Phủ tuyết, trắng bạc, ánh xanh dịu'],
    look: { style: 'frosted', palette: 'frost', lights: 'ice', topper: 'snowflake', decor: ['baubles', 'snowflakes'] },
    memoryShape: 'ornament',
    starters: [memory('ornament', 'A quiet moment', 'Một khoảnh khắc bình yên'), wish],
  },
  {
    id: 'trip',
    name: ['Trip Memories', 'Kỷ niệm chuyến đi'],
    blurb: ['Wooden branches, amber light, polaroids', 'Cành gỗ, ánh hổ phách, ảnh polaroid'],
    look: { style: 'wood', palette: 'amber', lights: 'amber', topper: 'star', decor: ['baubles'] },
    memoryShape: 'polaroid',
    starters: [
      memory('polaroid', 'The day we arrived', 'Ngày tụi mình đến nơi'),
      memory('polaroid', 'The best view', 'Cảnh đẹp nhất'),
      memory('polaroid', 'The goodbye', 'Lúc chia tay'),
      wish,
    ],
  },
  {
    id: 'datenight',
    name: ['Weekend Date Night', 'Hẹn hò cuối tuần'],
    blurb: ['Tiered tree, teal & rose-gold, an invite', 'Cây nhiều tầng, xanh ngọc & vàng hồng, thiệp mời'],
    look: { style: 'tiered', palette: 'rose', lights: 'tealrose', topper: 'heart', decor: ['baubles', 'ribbons'] },
    memoryShape: 'star',
    starters: [invite, note('gift', 'Our movie nights', 'Những tối xem phim'), note('envelope', 'Coffee walks', 'Cà phê dạo phố'), note('star', 'Goodnight', 'Chúc ngủ ngon')],
  },
  {
    id: 'rose',
    name: ['Rose Romance', 'Lãng mạn hoa hồng'],
    blurb: ['Slim tree, blush lights, ribbons', 'Cây thon, ánh hồng, ruy băng'],
    look: { style: 'slim', palette: 'pastel', lights: 'rose', topper: 'heart', decor: ['baubles', 'ribbons', 'gifts'] },
    memoryShape: 'polaroid',
    starters: [memory('polaroid', 'When I knew', 'Lúc mình nhận ra'), wish, invite],
  },
  {
    id: 'firstxmas',
    name: ['First Christmas Together', 'Giáng sinh đầu tiên'],
    blurb: ['Pine, warm glow, a heart on top', 'Thông xanh, ánh vàng, trái tim trên đỉnh'],
    look: { style: 'pine', palette: 'rose', lights: 'warm', topper: 'heart', decor: ['baubles', 'ribbons', 'gifts'] },
    memoryShape: 'polaroid',
    starters: [
      card('memory', 'polaroid', ['The day we met', 'Ngày tụi mình gặp nhau'], ['Where were you, and what did you notice first?', 'Lúc đó ở đâu, và điều đầu tiên mình để ý là gì?']),
      card('memory', 'polaroid', ['Our first photo', 'Tấm hình chung đầu tiên'], ['Add the photo and say what happened just before it…', 'Thêm tấm hình và kể chuyện ngay trước lúc chụp…']),
      card('wish', 'envelope', ['Our first Christmas', 'Mùa Noel đầu tiên của tụi mình'], ['What do you hope this first Christmas together feels like?', 'Mình mong mùa Noel đầu tiên bên nhau sẽ như thế nào?']),
      card('wish', 'gift', ['A tradition to start', 'Thói quen mới của tụi mình'], ['Pick one thing to do together every December.', 'Chọn một việc tụi mình sẽ làm cùng nhau mỗi tháng Mười Hai.']),
    ],
  },
  {
    id: 'cabin',
    name: ['Winter Cabin & Cocoa', 'Cabin mùa đông & ca cao'],
    blurb: ['Wooden branches, firelight amber, a bell', 'Cành gỗ, ánh lửa hổ phách, chuông nhỏ'],
    look: { style: 'wood', palette: 'classic', lights: 'amber', topper: 'bell', decor: ['baubles', 'gifts', 'snowflakes'] },
    memoryShape: 'ornament',
    starters: [
      card('wish', 'gift', ['A cup of cocoa for you', 'Một ly ca cao cho bạn'], ['Warm words for a cold night…', 'Vài lời ấm áp cho đêm lạnh…']),
      card('memory', 'ornament', ['Our coziest night in', 'Đêm ở nhà ấm nhất'], ['The blanket, the film, who fell asleep first…', 'Cái chăn, bộ phim, ai ngủ gục trước…']),
      date(['Cocoa by the fire?', 'Ngồi uống ca cao với mình nha?'], ['I make the cocoa, you pick the film.', 'Mình pha ca cao, bạn chọn phim.'], ['Friday night', 'Tối thứ Sáu'], ['Christmas Eve', 'Đêm Giáng sinh']),
    ],
  },
  {
    id: 'longdistance',
    name: ['Long-Distance Love Letters', 'Thư tình yêu xa'],
    blurb: ['Slim tree, two-tone lights, sealed letters', 'Cây thon, đèn hai màu, những lá thư'],
    look: { style: 'slim', palette: 'champagne', lights: 'tealrose', topper: 'bow', decor: ['ribbons', 'baubles'] },
    memoryShape: 'polaroid',
    starters: [
      card('wish', 'envelope', ['Open when you miss me', 'Mở khi bạn nhớ mình'], ['Write what you would say if you were right there…', 'Viết điều bạn sẽ nói nếu đang ở ngay bên cạnh…']),
      card('wish', 'envelope', ['Open when you can’t sleep', 'Mở khi bạn khó ngủ'], ['A goodnight that crosses the distance…', 'Một lời chúc ngủ ngon vượt qua khoảng cách…']),
      card('memory', 'polaroid', ['The last time I saw you', 'Lần gần nhất mình gặp nhau'], ['What you keep replaying since then…', 'Điều mình cứ nhớ lại từ hôm đó…']),
      date(['A call on Christmas night?', 'Gọi nhau đêm Noel nha?'], ['Same film, two screens, one countdown.', 'Cùng một bộ phim, hai màn hình, đếm ngược cùng nhau.'], ['Christmas Eve', 'Đêm Giáng sinh'], ['Christmas Day', 'Ngày Giáng sinh']),
    ],
  },
  {
    id: 'starlight',
    name: ['Midnight Starlight', 'Sao đêm lấp lánh'],
    blurb: ['Tiered tree, icy lights, a crescent moon', 'Cây nhiều tầng, ánh xanh băng, trăng khuyết'],
    look: { style: 'tiered', palette: 'frost', lights: 'ice', topper: 'moon', decor: ['baubles', 'snowflakes'] },
    memoryShape: 'star',
    starters: [
      card('wish', 'star', ['My midnight wish', 'Điều ước lúc nửa đêm'], ['What did you wish for when the clock struck twelve?', 'Đúng 12 giờ, mình đã ước điều gì?']),
      card('memory', 'star', ['A night we stayed up', 'Đêm tụi mình thức khuya'], ['What you talked about until it was almost morning…', 'Chuyện tụi mình nói tới gần sáng…']),
      card('wish', 'envelope', ['What I never said out loud', 'Điều mình chưa nói thành lời'], ['It is easier to write it under the stars…', 'Viết dưới trời sao thì dễ nói hơn…']),
      date(['Stargazing with me?', 'Đi ngắm sao với mình nha?'], ['I bring the blanket.', 'Mình mang theo chăn.'], ['Saturday night', 'Tối thứ Bảy'], ['New Year’s Eve', 'Đêm giao thừa']),
    ],
  },
  {
    id: 'dalat',
    name: ['Cozy Dalat Getaway', 'Trốn lên Đà Lạt'],
    blurb: ['Frosted pine, pastel, misty-morning glow', 'Thông phủ sương, màu pastel, ánh ấm'],
    look: { style: 'frosted', palette: 'pastel', lights: 'warm', topper: 'angel', decor: ['baubles', 'ribbons'] },
    memoryShape: 'polaroid',
    starters: [
      card('memory', 'polaroid', ['Morning in the pine hills', 'Sáng giữa đồi thông'], ['The mist, the cold hands, the first coffee…', 'Sương mù, bàn tay lạnh, ly cà phê đầu ngày…']),
      card('memory', 'polaroid', ['Night market snacks', 'Ăn vặt chợ đêm'], ['Hot soy milk and what else did we try?', 'Sữa đậu nành nóng, rồi tụi mình ăn gì nữa?']),
      card('wish', 'ornament', ['Sweater weather', 'Trời se lạnh'], ['Why the cold is better with them…', 'Vì sao trời lạnh mà có người ấy thì vui hơn…']),
      date(['Run away to Dalat?', 'Trốn lên Đà Lạt với mình nha?'], ['Two tickets, one big jacket.', 'Hai vé xe, một cái áo khoác to.'], ['This weekend', 'Cuối tuần này'], ['After New Year', 'Sau Tết Tây']),
    ],
  },
  {
    id: 'beach',
    name: ['Beach Getaway', 'Trốn ra biển'],
    blurb: ['Sandy wooden tree, sea-glass lights', 'Cây gỗ màu cát, đèn xanh biển'],
    look: { style: 'wood', palette: 'champagne', lights: 'tealrose', topper: 'star', decor: ['baubles', 'gifts'] },
    memoryShape: 'polaroid',
    starters: [
      card('memory', 'polaroid', ['Sunrise by the sea', 'Bình minh trên biển'], ['Who woke up first?', 'Hôm đó ai dậy trước?']),
      card('memory', 'polaroid', ['Seafood night', 'Tối ăn hải sản'], ['What you ordered far too much of…', 'Món tụi mình gọi quá nhiều…']),
      card('wish', 'gift', ['A summer promise in December', 'Lời hẹn mùa hè giữa tháng Mười Hai'], ['Where should the waves find you both next year?', 'Năm sau tụi mình ra biển nào?']),
      date(['A walk on the sand?', 'Đi dạo biển với mình nha?'], ['Barefoot, no phones.', 'Đi chân trần, cất điện thoại.'], ['At sunset', 'Lúc hoàng hôn'], ['After dinner', 'Sau bữa tối']),
    ],
  },
  {
    id: 'newyear',
    name: ['New Year Countdown', 'Đếm ngược năm mới'],
    blurb: ['Midnight sky, gold confetti, fireworks', 'Trời nửa đêm, kim tuyến vàng, pháo hoa'],
    look: { style: 'tiered', palette: 'champagne', lights: 'multi', topper: 'star', decor: ['baubles', 'ribbons', 'gifts'], occasion: 'newyear' },
    colors: { foliage: '#1d4a63' },
    memoryShape: 'polaroid',
    starters: [
      card('memory', 'polaroid', ['Our best moment this year', 'Khoảnh khắc đẹp nhất năm nay'], ['The one you would live again…', 'Khoảnh khắc mình muốn được sống lại…']),
      card('wish', 'star', ['My wish for your new year', 'Lời chúc năm mới'], ['What do you hope the new year brings them?', 'Mình mong năm mới mang đến cho người ấy điều gì?']),
      card('wish', 'envelope', ['One thing to do together', 'Một điều mình làm cùng nhau'], ['A promise for the two of you…', 'Một lời hẹn cho hai đứa…']),
      date(['Count down with me?', 'Cùng đếm ngược với mình nha?'], ['Ten, nine, eight… right next to you.', 'Mười, chín, tám… ngay bên cạnh bạn.'], ['New Year’s Eve', 'Đêm giao thừa'], ['New Year’s Day', 'Ngày đầu năm']),
    ],
  },
  {
    id: 'tet-mai',
    name: ['Tết: Apricot Blossom', 'Tết mai vàng'],
    blurb: ['Golden mai, red lanterns, lì xì', 'Mai vàng, đèn lồng đỏ, lì xì'],
    look: { archetype: 'blossom_tet', style: 'pine', palette: 'champagne', lights: 'warm', topper: 'star', decor: ['baubles', 'ribbons', 'gifts'], occasion: 'tet' },
    colors: { foliage: '#f2b707', ornaments: '#c8202e' },
    memoryShape: 'polaroid',
    // asking for a box puts lì xì under the tree even when the cards are kept; a plain one changes none
    giftBoxes: [{ surprise: 'heart' }],
    starters: [
      card('wish', 'envelope', ['A wish for the new year', 'Lời chúc đầu năm'], ['Health, luck, love: what do you wish them first?', 'Sức khỏe, tài lộc, tình duyên: mình chúc người ấy điều gì trước?']),
      card('memory', 'polaroid', ['Under the apricot blossoms', 'Dưới cành mai'], ['Add the photo of you two among the flowers…', 'Thêm tấm hình hai đứa bên hoa…']),
      card('wish', 'star', ['This year, together', 'Năm mới bên nhau'], ['One thing you hope the year brings the two of you…', 'Một điều mình mong năm mới mang đến cho hai đứa…']),
      date(['Come for bánh tét?', 'Qua nhà mình ăn bánh tét nha?'], ['Bring your appetite.', 'Nhớ để bụng đói nha.'], ['1st day of Tết', 'Mùng 1 Tết'], ['2nd day of Tết', 'Mùng 2 Tết']),
    ],
  },
  {
    id: 'tet-dao',
    name: ['Tết: Peach Blossom', 'Tết đào hồng'],
    blurb: ['Pink đào, red lanterns, lì xì', 'Đào phai, đèn lồng đỏ, lì xì'],
    look: { archetype: 'blossom_tet', style: 'pine', palette: 'rose', lights: 'rose', topper: 'heart', decor: ['baubles', 'ribbons', 'gifts'], occasion: 'tet' },
    colors: { foliage: PEACH_PINK, ornaments: '#c8202e' },
    memoryShape: 'polaroid',
    // asking for a box puts lì xì under the tree even when the cards are kept; a plain one changes none
    giftBoxes: [{ surprise: 'heart' }],
    starters: [
      card('wish', 'envelope', ['A wish for the new year', 'Lời chúc đầu năm'], ['Health, luck, love: what do you wish them first?', 'Sức khỏe, tài lộc, tình duyên: mình chúc người ấy điều gì trước?']),
      card('memory', 'polaroid', ['Under the peach blossoms', 'Dưới cành đào'], ['Add the photo of you two among the flowers…', 'Thêm tấm hình hai đứa bên hoa…']),
      card('wish', 'star', ['This year, together', 'Năm mới bên nhau'], ['One thing you hope the year brings the two of you…', 'Một điều mình mong năm mới mang đến cho hai đứa…']),
      date(['Come for bánh chưng?', 'Qua nhà mình ăn bánh chưng nha?'], ['Bring your appetite.', 'Nhớ để bụng đói nha.'], ['1st day of Tết', 'Mùng 1 Tết'], ['2nd day of Tết', 'Mùng 2 Tết']),
    ],
  },
  {
    id: 'gratitude',
    name: ['Year-End Gratitude', 'Cảm ơn cuối năm'],
    blurb: ['Classic pine, many colours, thank-you notes', 'Thông cổ điển, đèn nhiều màu, lời cảm ơn'],
    look: { style: 'pine', palette: 'amber', lights: 'multi', topper: 'star', decor: ['baubles', 'ribbons', 'gifts'] },
    memoryShape: 'ornament',
    starters: [
      card('wish', 'envelope', ['Thank you for this year', 'Cảm ơn vì năm nay'], ['One thing they did that you still think about…', 'Một điều người ấy đã làm mà mình vẫn nhớ…']),
      card('memory', 'ornament', ['The hard month we got through', 'Tháng khó khăn mình đã qua'], ['How they stayed with you…', 'Người ấy đã ở bên mình ra sao…']),
      card('wish', 'star', ['Proud of you', 'Tự hào về bạn'], ['What they achieved, even the small things…', 'Những điều người ấy đã làm được, kể cả việc nhỏ…']),
      card('wish', 'gift', ['For next year', 'Cho năm tới'], ['One hope for the two of you…', 'Một điều mong cho hai đứa…']),
    ],
  },
];

export function starterCards(tpl: Template, lang: Lang, from: string, silhouette = silhouetteOf(tpl.look), taken: Card['pos'][] = []): Card[] {
  const i = lang === 'vi' ? 1 : 0;
  const cards: Card[] = [];
  for (const s of tpl.starters) {
    cards.push({
      id: uid(),
      category: s.category,
      shape: s.shape,
      title: s.title[i],
      message: s.message[i],
      from: s.from || from,
      date: '',
      pos: freeSpot(silhouette, [...taken, ...cards.map((c) => c.pos)]),
      invite: s.category === 'invite' ? { time: '', location: '', slots: (s.slots ?? []).map((p) => p[i]) } : undefined,
      placeholder: true,
    });
  }
  return cards;
}

const isDefaultTitle = (title: string) =>
  ['', 'My new tree', 'Cây mới của mình', 'Our Christmas Tree', 'Cây Noel của tụi mình'].includes(title.trim());

/** Registers the template's card types and hangs `cards`, up to what a tree can hold. */
function hang(tree: Tree, tpl: Template, cards: Card[]): Tree {
  const typed = (tpl.cardTypes ?? []).reduce((x, type) => (x.cardTypes.some((c) => c.id === type.id) ? x : saveType(x, type)), tree);
  // a type that did not fit leaves its cards as wishes
  const missing = new Set((tpl.cardTypes ?? []).filter((t) => !typed.cardTypes.some((c) => c.id === t.id)).map((t) => t.id));
  const added = cards.map((c) => (missing.has(c.category) ? { ...c, category: 'wish' } : c));
  return { ...typed, cards: [...typed.cards, ...added].slice(0, MAX_CARDS) };
}

/**
 * Without `replaceCards`, only silhouette, colours, lights, topper and a default title change: cards and
 * decorations stay, and a template with cards of its own (`addsCards`) hangs the ones not there yet.
 * With it, the tree takes the whole look and the theme's starter cards.
 * Either way, a template's gift boxes join the ones already under the tree.
 */
export function applyTemplate(tree: Tree, tpl: Template, replaceCards: boolean, lang: Lang): Tree {
  const out = restyle(tree, tpl, replaceCards, lang);
  // boxes are chosen anew with a new set of cards, or with new boxes
  if (replaceCards) { delete out.giftSlots; delete out.boxes; }
  if (tpl.boxes) out.boxes = tpl.boxes;
  else if (tpl.giftBoxes?.length) delete out.boxes;
  if (!tpl.giftBoxes?.length) return out;
  const decor: Tree['decor'] = out.decor.includes('gifts') ? out.decor : [...out.decor, 'gifts'];
  if (tpl.onlyGifts) return standGifts({ ...out, decor }, tpl.giftBoxes);
  const placed = placeGifts({ ...out, decor }, tpl.giftBoxes);
  if (!out.giftSlots) return placed;
  // boxes that join a few must be seen too
  const added = (placed.gifts ?? []).filter((b) => !out.gifts?.includes(b)).map((b) => b.slot);
  return { ...placed, giftSlots: [...new Set([...out.giftSlots, ...added])].sort((a, b) => a - b) };
}

function restyle(tree: Tree, tpl: Template, replaceCards: boolean, lang: Lang): Tree {
  const { archetype = 'classic_pine', style, palette, lights, topper, decor } = tpl.look;
  // without colours of its own, a template's presets must not stay hidden behind hand-picked ones
  const styled: Tree = { ...tree, archetype, style, palette, lights, topper, colors: tpl.colors && { ...tpl.colors } };
  if (!tpl.keepsOccasion) {
    if (tpl.look.occasion) styled.occasion = tpl.look.occasion;
    else delete styled.occasion;
  }
  if (tpl.title && isDefaultTitle(tree.title)) styled.title = tpl.title;
  if (replaceCards) return hang({ ...styled, decor: [...decor], cards: [] }, tpl, starterCards(tpl, lang, tree.fromName));
  if (!tpl.addsCards) return styled;
  const i = lang === 'vi' ? 1 : 0;
  const starters = tpl.starters.filter((s) => !tree.cards.some((c) => c.category === s.category && c.title === s.title[i]));
  return hang(styled, tpl, starterCards({ ...tpl, starters }, lang, tree.fromName, silhouetteOf(tpl.look), tree.cards.map((c) => c.pos)));
}

/**
 * Applies the style, but the tree's cards and card types give way to the template's. Decorations and
 * gift boxes are treated as in `applyTemplate`. A template without cards leaves the tree empty.
 */
export function applyReplacingCards(tree: Tree, tpl: Template, lang: Lang): Tree {
  return applyTemplate({ ...tree, cards: [], cardTypes: [] }, { ...tpl, addsCards: true }, false, lang);
}

/** A brand new tree from a template, for the same two people and with the same card types. */
export function newTreeFrom(current: Tree, tpl: Template, lang: Lang): Tree {
  const base = { ...emptyTree(lang), fromName: current.fromName, forName: current.forName, cardTypes: current.cardTypes };
  return applyTemplate(base, tpl, true, lang);
}

export function emptyTree(lang: Lang): Tree {
  return {
    version: 2,
    id: uid(),
    title: lang === 'vi' ? 'Cây mới của mình' : 'My new tree',
    forName: '',
    fromName: '',
    archetype: 'classic_pine',
    style: 'pine',
    palette: 'classic',
    lights: 'warm',
    topper: 'star',
    decor: ['baubles'],
    editMode: 'view',
    cardTypes: [],
    finaleMessage: '',
    cards: [],
  };
}

/** The return gift: names swapped, fresh starters, and none of the sender's cards. */
export function giftBackTree(received: Tree, lang: Lang, templateId = 'classic'): Tree {
  const tpl = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const base: Tree = {
    ...emptyTree(lang),
    fromName: received.forName,
    forName: received.fromName,
    title: received.fromName
      ? lang === 'vi' ? `Cây tặng lại ${received.fromName}` : `A tree back for ${received.fromName}`
      : lang === 'vi' ? 'Cây tặng lại' : 'A tree back',
  };
  return applyTemplate(base, tpl, true, lang);
}
