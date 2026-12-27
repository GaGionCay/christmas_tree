/**
 * Schema guard for AI-generated tree templates, shared by the serverless function and the UI.
 * Its only runtime import is the equally plain archetype list: the function runs both in Node.
 */
import type { Archetype, CardType, LightColor, Shape, Topper, TreeStyle } from '../types.js';
import { ARCHETYPES, resolveArchetype } from './archetypes.js';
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

export interface GeneratedTemplate {
  name: string;
  /** Title for the tree itself. */
  treeTitle?: string;
  description: string;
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

const fallbackStarters = (archetype: Archetype, lang: 'en' | 'vi'): StarterCard[] =>
  ARCHETYPES[archetype].starters[lang].map((title) => ({
    category: 'wish',
    shape: 'envelope',
    title,
    message: lang === 'vi' ? 'Viết điều bạn muốn người ấy nghe trong mùa Giáng sinh này…' : 'Write what you want them to hear this Christmas…',
  }));

/**
 * Turns anything into a usable template: unknown fields are dropped, bad values get safe defaults.
 * With the `prompt`, a theme the model missed still picks its archetype.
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
  const archetype = resolveArchetype(t.archetype, prompt);
  const look = ARCHETYPES[archetype];
  // the model designed a different tree: its body colour and default star would hide the theme
  const overridden = archetype !== 'classic_pine' && oneOf(t.archetype, [archetype], 'classic_pine') !== archetype;
  const topper = oneOf(t.topper, TOPPER_IDS, look.topper);
  const lighting = oneOf(t.lighting, LIGHTING, look.lighting);
  const treeTitle = text(t.treeTitle, 60);
  return {
    ...(treeTitle && { treeTitle }),
    name: text(t.name, 40, lang === 'vi' ? 'Mẫu mới' : 'New template'),
    description: text(t.description, 120),
    archetype,
    silhouette: oneOf(t.silhouette, SILHOUETTES, 'pine'),
    foliageColor: hex(overridden ? undefined : t.foliageColor, look.colors.foliage),
    lightColor: hex(t.lightColor, look.colors.lights),
    accentColor: hex(t.accentColor, look.colors.ornaments),
    lighting,
    topper: overridden && topper === 'star' ? look.topper : topper,
    starterCards: cards.length || starterCards.length ? starterCards : fallbackStarters(archetype, lang),
    ...(types.length && { customCardTypes: types }),
    ...(cards.length && { cards }),
  };
}

/** The app's own template shape. Generated text is in one language, so both slots carry it. */
export function toTemplate(g: GeneratedTemplate, id: string): Template {
  const pair = (s: string): [string, string] => [s, s];
  return {
    id,
    name: pair(g.name),
    blurb: pair(g.description),
    look: { archetype: g.archetype, style: g.silhouette, palette: 'classic', lights: g.lighting, topper: g.topper, decor: ['baubles', 'gifts'] },
    colors: { foliage: g.foliageColor, lights: g.lightColor, ornaments: g.accentColor },
    memoryShape: 'polaroid',
    title: g.treeTitle,
    cardTypes: g.customCardTypes,
    addsCards: !!g.cards,
    starters: (g.cards?.map((c) => ({ ...c, category: c.typeId })) ?? g.starterCards.map((c) => ({ ...c, from: '' }))).map((c) => ({
      category: c.category, shape: c.shape, from: c.from, title: pair(c.title), message: pair(c.message), slots: c.slots?.map(pair),
    })),
  };
}
