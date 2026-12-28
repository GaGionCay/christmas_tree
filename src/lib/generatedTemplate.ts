/**
 * Schema guard for AI-generated tree templates, shared by the serverless function and the UI.
 * Its only runtime imports are the equally plain archetype and gift lists: the function runs all of them in Node.
 */
import type { Archetype, CardType, LightColor, Occasion, Shape, Surprise, Topper, TreeStyle } from '../types.js';
import { ARCHETYPES, PEACH_PINK, resolveArchetype } from './archetypes.js';
import { resolveOccasion, type OccasionId } from './occasion.js';
import { GIFT_SLOTS, MAX_GIFT_LABEL, MAX_GIFT_NOTE, SURPRISE_IDS } from './gifts.js';
import type { Template } from '../data/templates.js';

export type Provider = 'openrouter' | 'gemini' | 'mock';

export interface StarterCard {
  category: 'memory' | 'wish' | 'invite';
  shape: Shape;
  title: string;
  message: string;
  /** Invites only. */
  slots?: string[];
}

/** A card the prompt asked for, filed under a custom or built-in card type. */
export interface ThemedCard {
  typeId: string;
  shape: Shape;
  title: string;
  message: string;
  from: string;
  /** Invites only. */
  slots?: string[];
}

/** A gift box the prompt asked for under the tree. */
export interface GeneratedGift {
  surpriseType: Surprise;
  label?: string;
  note?: string;
  boxColor?: string;
  ribbonColor?: string;
}

export interface GeneratedTemplate {
  name: string;
  /** Title for the tree itself. */
  treeTitle?: string;
  description: string;
  /** The holiday, when the theme names one. */
  occasion?: OccasionId;
  archetype: Archetype;
  /** Variant of a classic pine. */
  silhouette: TreeStyle;
  lighting: LightColor;
  foliageColor: string;
  lightColor: string;
  accentColor: string;
  topper: Topper;
  /** Empty when `cards` is present. */
  starterCards: StarterCard[];
  customCardTypes?: CardType[];
  cards?: ThemedCard[];
  giftBoxes?: GeneratedGift[];
}

export const MAX_PROMPT = 300;
export const MAX_THEMED_TYPES = 8;
export const MAX_THEMED_CARDS = 20;
export const MAX_STARTERS = 6;
export const SILHOUETTES: readonly TreeStyle[] = ['pine', 'frosted', 'wood', 'slim', 'tiered'];
export const TOPPER_IDS: readonly Topper[] = ['star', 'snowflake', 'angel', 'bow', 'moon', 'bell', 'heart', 'gear', 'cherry', 'crystal'];
export const LIGHTING: readonly LightColor[] = ['warm', 'multi', 'ice', 'rose', 'amber', 'tealrose'];
export const SHAPES: readonly Shape[] = ['ornament', 'gift', 'star', 'envelope', 'polaroid'];
const CATEGORIES = ['memory', 'wish', 'invite'] as const;
const DEFAULT_SHAPE = { memory: 'polaroid', wish: 'envelope', invite: 'envelope' } as const;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Plain text only: control characters (other than newlines) are dropped. */
const text = (v: unknown, max: number, fallback = '') =>
  (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max) : '') || fallback;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return (list as readonly string[]).includes(s) ? (s as T) : fallback;
};
const hex = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : fallback;

const TYPE_COLORS = ['#c89b3c', '#0ac8b9', '#e5395a', '#b46cff', '#4f9dff', '#3fbf6f', '#ff8a3d', '#ff7ab6'];
/** The names a model may use for the app's own types. */
const BUILTIN_ALIASES: Record<string, string> = {
  memory: 'memory', memories: 'memory', 'kỷ niệm': 'memory',
  wish: 'wish', wishes: 'wish', 'wishes & notes': 'wish', 'lời chúc': 'wish',
  invite: 'invite', invites: 'invite', 'thiệp mời': 'invite', 'lời mời': 'invite',
};

const key = (v: unknown) => text(v, 40).normalize('NFC').toLowerCase();
/** The same name always gets the same id, so applying a theme twice does not duplicate its types. */
const typeId = (name: string) => {
  let h = 0x811c9dc5;
  for (const ch of key(name)) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193);
  return `ai-${(h >>> 0).toString(36)}`;
};

const slotsOf = (v: unknown) => (Array.isArray(v) ? v : []).map((s) => text(s, 60)).filter(Boolean).slice(0, 4);

/** The custom types, and what every id or name the model used for a type resolves to. */
function cardTypesOf(v: unknown): { types: CardType[]; refs: Map<string, string> } {
  const types: CardType[] = [];
  const refs = new Map(Object.entries(BUILTIN_ALIASES));
  for (const raw of Array.isArray(v) ? v : []) {
    const c = obj(raw);
    const name = text(c.label, 24) || text(c.name, 24);
    if (!name) continue;
    let id: string | undefined = BUILTIN_ALIASES[key(name)];
    if (!id) {
      id = typeId(name);
      if (!types.some((x) => x.id === id)) {
        if (types.length >= MAX_THEMED_TYPES) continue;
        const icon = text(c.emoji, 40) || text(c.icon, 40);
        // cutting a long string could split an emoji in half
        types.push({ id, name, icon: icon && icon.length <= 16 ? icon : '🏷️', color: hex(c.color, TYPE_COLORS[types.length % TYPE_COLORS.length]) });
      }
    }
    for (const ref of [c.id, name]) if (key(ref)) refs.set(key(ref), id);
  }
  return { types, refs };
}

/** Every card ends up on a type that exists, and every custom type ends up with a card. */
function themedCards(list: unknown, types: CardType[], refs: Map<string, string>, lang: 'en' | 'vi'): ThemedCard[] {
  const drafts = (Array.isArray(list) ? list : []).map(obj).filter((c) => text(c.title, 80)).slice(0, MAX_THEMED_CARDS);
  const ids = drafts.map((c) => {
    const ref = key(c.typeId ?? c.category);
    return refs.get(ref) ?? (types.some((x) => x.id === ref) ? ref : undefined);
  });
  const unused = types.filter((x) => !ids.includes(x.id));
  const cards = drafts.map((c, i): ThemedCard => {
    // a bad reference most likely meant a type that still has no card
    const id = ids[i] ?? unused.shift()?.id ?? 'wish';
    const card: ThemedCard = {
      typeId: id,
      shape: oneOf(c.shape, SHAPES, id === 'memory' ? 'polaroid' : 'envelope'),
      title: text(c.title, 80),
      message: text(c.message, 600),
      from: text(c.from, 40) || text(c.sender, 40),
    };
    if (id === 'invite') card.slots = slotsOf(c.slots);
    return card;
  });
  for (const type of unused) {
    const card: ThemedCard = {
      typeId: type.id, shape: 'envelope', title: type.name, from: '',
      message: lang === 'vi' ? 'Viết lời nhắn cho thiệp này…' : 'Write the message for this card…',
    };
    if (cards.length < MAX_THEMED_CARDS) cards.push(card);
    else {
      // make room by replacing a card from a type that has several
      for (let i = cards.length - 1; i >= 0; i--) {
        if (cards.filter((x) => x.typeId === cards[i].typeId).length < 2) continue;
        cards[i] = card;
        break;
      }
    }
  }
  return cards;
}

const GIFT_MENTION = /lì xì|li xi|red envelope|lucky money|hộp quà|hop qua|quà dưới|gift[\s-]?box|surprise box|\b(present|gift)s? (under|beneath|below)\b|\bpop(s|ping)?[\s-]?up/;
const OPENING = /mở|bật|bên trong|\bopen|\bpop|\binside/;
const TOPPER_PHRASE = /(ngôi sao|bông tuyết|trái tim|trái tym) (trên |ở )?đỉnh|\b(star|heart|snowflake)( topper| on( the)? top)/g;
const SURPRISE_WORDS: Record<Surprise, RegExp> = {
  heart: /trái tim|trái tym|\bhearts?\b/,
  star: /ngôi sao|\bstars?\b/,
  snowflake: /bông tuyết|\bsnowflakes?\b/,
  sparkle: /pháo hoa|lấp lánh|\bsparkles?\b|\bfireworks?\b/,
};

/** The surprises a prompt asks its gift boxes for, in the order it names them. */
function surprisesIn(prompt: string): Surprise[] {
  const lower = prompt.normalize('NFC').toLowerCase();
  if (!GIFT_MENTION.test(lower)) return [];
  // only the clauses about the boxes: a star on top or twinkling lights are not surprises
  const about = lower.split(/[.!?;,\n]+/).filter((c) => GIFT_MENTION.test(c) || OPENING.test(c)).join(' | ').replace(TOPPER_PHRASE, ' ');
  return SURPRISE_IDS.map((id) => ({ id, at: about.search(SURPRISE_WORDS[id]) }))
    .filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.id);
}

/** Valid boxes only. A surprise the prompt names fills in for a missing or unknown one. */
function giftBoxesOf(v: unknown, prompt: string): GeneratedGift[] {
  const drafts = (Array.isArray(v) ? v : []).filter((g) => g && typeof g === 'object').map(obj);
  const given = drafts.map((g) => SURPRISE_IDS.find((id) => id === key(g.surpriseType ?? g.surprise)));
  const asked = surprisesIn(prompt);
  const spare = asked.filter((id) => !given.includes(id));
  const boxes: GeneratedGift[] = [];
  drafts.forEach((g, i) => {
    const surpriseType = given[i] ?? spare.shift();
    if (!surpriseType) return;
    const label = text(g.label, MAX_GIFT_LABEL), note = text(g.note, MAX_GIFT_NOTE);
    const boxColor = hex(g.boxColor, ''), ribbonColor = hex(g.ribbonColor, '');
    boxes.push({ surpriseType, ...(label && { label }), ...(note && { note }), ...(boxColor && { boxColor }), ...(ribbonColor && { ribbonColor }) });
  });
  return (boxes.length ? boxes : asked.map((surpriseType) => ({ surpriseType }))).slice(0, GIFT_SLOTS);
}

const STARTER_MESSAGE: Record<OccasionId, Record<'en' | 'vi', string>> = {
  noel: { en: 'Write what you want them to hear this Christmas…', vi: 'Viết điều bạn muốn người ấy nghe trong mùa Giáng sinh này…' },
  newyear: { en: 'Write what you wish them for the new year…', vi: 'Viết điều bạn chúc người ấy trong năm mới…' },
  tet: { en: 'Write your Tết wish for them…', vi: 'Viết lời chúc Tết dành cho người ấy…' },
};

const fallbackStarters = (archetype: Archetype, lang: 'en' | 'vi', occasion: OccasionId = 'noel'): StarterCard[] =>
  ARCHETYPES[archetype].starters[lang].map((title) => ({ category: 'wish', shape: 'envelope', title, message: STARTER_MESSAGE[occasion][lang] }));

/**
 * Turns anything into a usable template: unknown fields are dropped, bad values get safe defaults.
 * With the `prompt`, a theme or gift box surprise the model missed is still picked up.
 */
export function sanitizeGeneratedTemplate(input: unknown, lang: 'en' | 'vi' = 'vi', prompt = ''): GeneratedTemplate {
  const t = obj(input);
  const { types, refs } = cardTypesOf(t.customCardTypes);
  // with custom types but no `cards`, the model may have filed them under starterCards
  const asked = Array.isArray(t.cards) && t.cards.length ? t.cards : types.length ? t.starterCards : [];
  const cards = themedCards(asked, types, refs, lang);
  const starterCards: StarterCard[] = [];
  for (const raw of !cards.length && Array.isArray(t.starterCards) ? t.starterCards : []) {
    const c = obj(raw);
    const title = text(c.title, 80);
    if (!title) continue;
    const category = oneOf(c.category, CATEGORIES, 'wish');
    const card: StarterCard = { category, shape: oneOf(c.shape, SHAPES, DEFAULT_SHAPE[category]), title, message: text(c.message, 600) };
    if (category === 'invite') card.slots = slotsOf(c.slots);
    starterCards.push(card);
    if (starterCards.length >= MAX_STARTERS) break;
  }
  const occasion = resolveOccasion(t.occasion, prompt);
  const archetype = resolveArchetype(t.archetype, prompt, occasion === 'tet');
  const look = ARCHETYPES[archetype];
  // đào is the same tree as mai in another colour
  const peach = archetype === 'blossom_tet' && /hoa đào|cây đào|cành đào|đào phai|hoa dao|cay dao|canh dao|peach/i.test(prompt.normalize('NFC'))
    && !/hoa mai|cây mai|mai vàng|cay mai|apricot/i.test(prompt.normalize('NFC'));
  // the model designed a different tree: its body colour and default star would hide the theme
  const overridden = archetype !== 'classic_pine' && oneOf(t.archetype, [archetype], 'classic_pine') !== archetype;
  const topper = oneOf(t.topper, TOPPER_IDS, look.topper);
  const lighting = oneOf(t.lighting, LIGHTING, look.lighting);
  // at Tết nothing hangs as a gift box: it is a lì xì, and so is a wish when the theme asks for lì xì
  if (occasion === 'tet') {
    const lower = prompt.normalize('NFC').toLowerCase();
    const wishes = /lì xì|li xi|red envelope/.test(lower) && !/thẻ lộc|the loc/.test(lower);
    for (const c of [...cards, ...starterCards]) {
      const wish = 'typeId' in c ? c.typeId === 'wish' : c.category === 'wish';
      if (c.shape === 'gift' || (wishes && wish)) c.shape = 'envelope';
    }
  }
  const treeTitle = text(t.treeTitle, 60);
  const giftBoxes = giftBoxesOf(t.giftBoxes ?? t.gifts, prompt);
  return {
    ...(treeTitle && { treeTitle }),
    name: text(t.name, 40, lang === 'vi' ? 'Mẫu mới' : 'New template'),
    description: text(t.description, 120),
    ...(occasion && { occasion }),
    archetype,
    silhouette: oneOf(t.silhouette, SILHOUETTES, 'pine'),
    foliageColor: hex(overridden ? undefined : t.foliageColor, peach ? PEACH_PINK : look.colors.foliage),
    lightColor: hex(t.lightColor, look.colors.lights),
    accentColor: hex(t.accentColor, look.colors.ornaments),
    lighting,
    topper: overridden && topper === 'star' ? look.topper : topper,
    starterCards: cards.length || starterCards.length ? starterCards : fallbackStarters(archetype, lang, occasion),
    ...(types.length && { customCardTypes: types }),
    ...(cards.length && { cards }),
    ...(giftBoxes.length && { giftBoxes }),
  };
}

/** The app's own template shape. Generated text is in one language, so both slots carry it. */
export function toTemplate(g: GeneratedTemplate, id: string): Template {
  const pair = (s: string): [string, string] => [s, s];
  const occasion: Occasion | undefined = g.occasion === 'noel' ? undefined : g.occasion;
  return {
    id,
    name: pair(g.name),
    blurb: pair(g.description),
    look: { archetype: g.archetype, style: g.silhouette, palette: 'classic', lights: g.lighting, topper: g.topper, decor: ['baubles', 'gifts'], ...(occasion && { occasion }) },
    colors: { foliage: g.foliageColor, lights: g.lightColor, ornaments: g.accentColor },
    memoryShape: 'polaroid',
    keepsOccasion: !g.occasion,
    title: g.treeTitle,
    cardTypes: g.customCardTypes,
    addsCards: !!g.cards,
    giftBoxes: g.giftBoxes?.map((b) => ({
      surprise: b.surpriseType, label: b.label, note: b.note, color: b.boxColor, ribbon: b.ribbonColor,
    })),
    starters: (g.cards?.map((c) => ({ ...c, category: c.typeId })) ?? g.starterCards.map((c) => ({ ...c, from: '' }))).map((c) => ({
      category: c.category, shape: c.shape, from: c.from, title: pair(c.title), message: pair(c.message), slots: c.slots?.map(pair),
    })),
  };
}
