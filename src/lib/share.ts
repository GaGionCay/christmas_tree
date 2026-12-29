import type { Card, CardType, Decor, GiftBox, Tree, TreeColors } from '../types';
import { GIFT_SLOTS, MAX_GIFT_LABEL, MAX_GIFT_NOTE, SURPRISE_IDS, giftAt, setGift } from './gifts';
import { BUILTIN_TYPES, MAX_CARD_TYPES, isBuiltin } from './cardTypes';
import { isHex } from './colors';
import { TOPPERS } from './toppers';
import { ARCHETYPE_IDS, silhouetteOf } from './archetypes';
import { clamp, freeSpot } from './layout';
import { uid } from './id';
import { BUNDLED_PHOTOS } from './photos';
import { MAX_MEDIA_CHARS, shrinkImage } from './media';

export const DECOR: readonly Decor[] = ['baubles', 'ribbons', 'gifts', 'snowflakes'];
/** Longer links get truncated by some chat apps. */
export const COMFORTABLE_LINK = 8000;
/** What photos are shrunk to reach, when they can. */
export const PREFERRED_LINK_DATA = 64_000;
export const MAX_LINK_DATA = 200_000;
/** [longest side, JPEG quality], best first. */
const PHOTO_STEPS = [[1280, 0.8], [960, 0.75], [720, 0.7], [560, 0.65], [420, 0.6], [320, 0.5]] as const;

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;
const str = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Only bundled photos, https links and inline images survive an import. */
export function safeImage(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  if (Object.hasOwn(BUNDLED_PHOTOS, v)) return v;
  if (v.startsWith('data:image/') && v.length <= MAX_MEDIA_CHARS) return v;
  if (/^https:\/\/\S+$/i.test(v) && v.length < 2000) return v;
  return undefined;
}

function cardTypesOf(v: unknown): CardType[] {
  const out: CardType[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const c = obj(raw);
    const id = str(c.id, 40);
    const name = str(c.name, 24).trim();
    if (!id || !name || id === 'voucher' || isBuiltin(id) || out.some((x) => x.id === id)) continue;
    out.push({ id, name, color: isHex(c.color) ? c.color : BUILTIN_TYPES[1].color, icon: str(c.icon, 16).trim() || '🏷️' });
    if (out.length >= MAX_CARD_TYPES) break;
  }
  return out;
}

function colorsOf(v: unknown): TreeColors | undefined {
  const c = obj(v);
  const out: TreeColors = {};
  for (const k of ['foliage', 'lights', 'ornaments'] as const) {
    const value = c[k];
    if (isHex(value)) out[k] = value.toLowerCase();
  }
  return Object.keys(out).length ? out : undefined;
}

function giftsOf(v: unknown): GiftBox[] | undefined {
  let tree = {} as Tree;
  for (const raw of Array.isArray(v) ? v.slice(0, 60) : []) {
    const g = obj(raw);
    const slot = g.slot as number;
    if (!Number.isInteger(slot) || slot < 0 || slot >= GIFT_SLOTS) continue;
    const surprise = oneOf(g.surprise, SURPRISE_IDS, giftAt({}, slot).surprise);
    const paint = (c: unknown) => (isHex(c) ? c.toLowerCase() : undefined);
    const color = paint(g.color), ribbon = paint(g.ribbon);
    tree = setGift(tree, {
      slot, surprise, label: str(g.label, MAX_GIFT_LABEL) || undefined, note: str(g.note, MAX_GIFT_NOTE) || undefined,
      ...(color && { color }), ...(ribbon && { ribbon }),
    });
  }
  return tree.gifts;
}

/** Validates untrusted JSON (imported file, shared link, old localStorage) into a Tree. */
export function sanitizeTree(input: unknown): Tree {
  const t = obj(input);
  if (!Array.isArray(t.cards)) throw new Error('Not a MerryConnect tree file');
  if (typeof t.version === 'number' && t.version > 2) throw new Error('This tree was made with a newer version of MerryConnect');
  const style = oneOf(t.style, ['pine', 'frosted', 'wood', 'slim', 'tiered'] as const, 'pine');
  // trees saved before there were archetypes are classic pines
  const archetype = oneOf(t.archetype, ARCHETYPE_IDS, 'classic_pine');
  const cardTypes = cardTypesOf(t.cardTypes);
  const cards: Card[] = [];
  const ids = new Set<string>();
  for (const raw of t.cards.slice(0, 60)) {
    const c = obj(raw);
    const p = obj(c.pos);
    let id = str(c.id, 40) || uid();
    if (ids.has(id)) id = uid();
    ids.add(id);
    const pos =
      Number.isFinite(p.h) && Number.isFinite(p.a)
        ? { h: clamp(p.h as number, 0.02, 0.86), a: p.a as number }
        : freeSpot(silhouetteOf({ style, archetype }), cards.map((x) => x.pos));
    let alt: Card['alt'];
    if (c.alt) {
      const a = obj(c.alt);
      const pick = (v: unknown) => ({ title: str(obj(v).title, 80), message: str(obj(v).message, 2000) });
      alt = { en: pick(a.en), vi: pick(a.vi) };
    }
    // older trees had 'voucher' cards: they become ordinary wishes, keeping text and photo
    const category = oneOf(c.category, [...BUILTIN_TYPES, ...cardTypes].map((x) => x.id), 'wish');
    const inv = obj(c.invite);
    const invite =
      category === 'invite'
        ? {
            time: str(inv.time, 20),
            location: str(inv.location, 200),
            slots: (Array.isArray(inv.slots) ? inv.slots : []).map((v) => str(v, 60)).filter(Boolean).slice(0, 8),
          }
        : undefined;
    const image = safeImage(c.image);
    cards.push({
      id,
      category,
      shape: oneOf(c.shape, ['ornament', 'gift', 'star', 'envelope', 'polaroid'] as const, 'ornament'),
      invite,
      placeholder: c.placeholder === true || undefined,
      title: str(c.title, 80, '—'),
      message: str(c.message, 2000),
      from: str(c.from, 40),
      date: str(c.date, 10),
      image,
      imageOf: image ? str(c.imageOf, 40) || undefined : undefined,
      imageOmitted: (!image && (c.imageOmitted === true || !!str(c.image, 1))) || undefined,
      pos,
      alt,
    });
  }
  const gifts = giftsOf(t.gifts);
  const stand = [...new Set(Array.isArray(t.giftSlots) ? t.giftSlots : [])]
    .filter((n): n is number => Number.isInteger(n) && n >= 0 && n < GIFT_SLOTS).sort((a, b) => a - b);
  const occasion = t.occasion === 'newyear' || t.occasion === 'tet' ? t.occasion : undefined;
  return {
    version: 2,
    id: str(t.id, 40) || uid(),
    title: str(t.title, 60, 'Our Christmas Tree'),
    forName: str(t.forName, 40),
    fromName: str(t.fromName, 40),
    archetype,
    style,
    palette: oneOf(t.palette, ['classic', 'champagne', 'pastel', 'frost', 'amber', 'rose'] as const, 'classic'),
    lights: oneOf(t.lights, ['warm', 'multi', 'ice', 'rose', 'amber', 'tealrose'] as const, 'warm'),
    topper: oneOf(t.topper, TOPPERS.map((x) => x.id), 'star'),
    colors: colorsOf(t.colors),
    cardTypes,
    // version 1 trees always had baubles and let recipients edit
    decor: Array.isArray(t.decor) ? DECOR.filter((d) => (t.decor as unknown[]).includes(d)) : ['baubles'],
    editMode: oneOf(t.editMode, ['view', 'collaborative'] as const, 'collaborative'),
    finaleMessage: str(t.finaleMessage, 2000),
    note: str(t.note, 200) || undefined,
    ...(occasion && { occasion }),
    ...(gifts && { gifts }),
    ...(stand.length && stand.length < GIFT_SLOTS && { giftSlots: stand }),
    ...(t.boxes === 'gift' && { boxes: 'gift' as const }),
    cards,
  };
}

const toB64Url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const pipe = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(
    await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer(),
  );

/** Tells whether two data URLs are the same photo, without carrying the original around (FNV-1a). */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${s.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

export type Shrink = (src: string, maxSide: number, quality: number) => Promise<string | null>;

// the share dialog encodes again on every keystroke of its note
const shrunk = new WeakMap<Shrink, Map<string, Promise<string | null>>>();
function shrinkOnce(shrink: Shrink, src: string, maxSide: number, quality: number) {
  let cache = shrunk.get(shrink);
  if (!cache || cache.size > 300) shrunk.set(shrink, (cache = new Map()));
  const key = `${fingerprint(src)}:${maxSide}:${quality}`;
  let found = cache.get(key);
  if (!found) cache.set(key, (found = shrink(src, maxSide, quality)));
  return found;
}

const isUpload = (c: Card) => !!c.image?.startsWith('data:');
const omitPhoto = (c: Card): Card => ({ ...c, image: undefined, imageOf: undefined, imageOmitted: true });
const pack = async (tree: Tree, cards: Card[]) =>
  toB64Url(await pipe(new TextEncoder().encode(JSON.stringify({ ...tree, cards })), new CompressionStream('deflate-raw')));

async function shrinkPhotos(cards: Card[], shrink: Shrink, maxSide: number, quality: number) {
  const out: Card[] = [];
  // one at a time: decoding many large photos at once can run a phone out of memory
  for (const c of cards) {
    const small = isUpload(c) ? await shrinkOnce(shrink, c.image!, maxSide, quality) : null;
    out.push(small && small !== c.image ? { ...c, image: small, imageOf: c.imageOf ?? fingerprint(c.image!) } : c);
  }
  return out;
}

/**
 * Packs a tree into link data. Uploaded photos travel inside it, made smaller as needed. A photo that
 * still does not fit is left out and its card says so (`imageOmitted`); the tree itself is not changed.
 */
export async function encodeTree(tree: Tree, shrink: Shrink = shrinkImage): Promise<{ data: string; resized: number; droppedMedia: number }> {
  // anything else, such as a blob: address, only means something on this device
  const source = tree.cards.map((c) => (c.image && !safeImage(c.image) ? omitPhoto(c) : c));
  let cards = source;
  let data = await pack(tree, cards);
  if (data.length > PREFERRED_LINK_DATA && source.some(isUpload)) {
    let fits: { cards: Card[]; data: string } | undefined;
    for (const [maxSide, quality] of PHOTO_STEPS) {
      cards = await shrinkPhotos(source, shrink, maxSide, quality);
      data = await pack(tree, cards);
      if (data.length <= PREFERRED_LINK_DATA) break;
      if (data.length <= MAX_LINK_DATA) fits ??= { cards, data };
    }
    // too many photos for a short link: then the best quality that still opens
    if (data.length > PREFERRED_LINK_DATA && fits) ({ cards, data } = fits);
    while (data.length > MAX_LINK_DATA && cards.some(isUpload)) {
      const largest = cards.filter(isUpload).reduce((a, b) => (b.image!.length > a.image!.length ? b : a));
      cards = cards.map((c) => (c === largest ? omitPhoto(c) : c));
      data = await pack(tree, cards);
    }
  }
  return {
    data,
    resized: cards.filter((c, i) => c.image && c.image !== tree.cards[i].image).length,
    droppedMedia: cards.filter((c, i) => !c.image && tree.cards[i].image).length,
  };
}

/** A shared tree must stay under the 5 MB the database accepts. */
export const LIVE_LIMIT = 4_500_000;
const bytesOf = (tree: Tree) => new TextEncoder().encode(JSON.stringify(tree)).length;

/**
 * The copy of a tree that goes to a live link: uploaded photos are always made smaller, further if the
 * whole still does not fit, and as a last resort left out. The tree itself is not changed.
 */
export async function prepareLive(tree: Tree, shrink: Shrink = shrinkImage, limit = LIVE_LIMIT): Promise<{ tree: Tree; dropped: number }> {
  const source = tree.cards.map((c) => (c.image && !safeImage(c.image) ? omitPhoto(c) : c));
  let cards = source;
  for (const [maxSide, quality] of PHOTO_STEPS) {
    cards = await shrinkPhotos(source, shrink, maxSide, quality);
    if (bytesOf({ ...tree, cards }) <= limit) break;
  }
  while (bytesOf({ ...tree, cards }) > limit && cards.some(isUpload)) {
    const largest = cards.filter(isUpload).reduce((a, b) => (b.image!.length > a.image!.length ? b : a));
    cards = cards.map((c) => (c === largest ? omitPhoto(c) : c));
  }
  return { tree: { ...tree, cards }, dropped: cards.filter((c, i) => !c.image && tree.cards[i].image).length };
}

export async function decodeTree(data: string): Promise<Tree> {
  if (data.length > MAX_LINK_DATA) throw new Error('Link is too large');
  const bytes = await pipe(fromB64Url(data), new DecompressionStream('deflate-raw'));
  return sanitizeTree(JSON.parse(new TextDecoder().decode(bytes)));
}

/** Adds the partner's cards (and their card types) to mine; a card with the same id takes the incoming version. */
export function mergeTrees(mine: Tree, incoming: Tree): Tree {
  const map = new Map(mine.cards.map((c) => [c.id, c]));
  for (const c of incoming.cards) {
    const old = map.get(c.id);
    if (old) {
      // a photo that came back shrunk, or not at all, must not replace the original
      const keep = old.image && (!c.image || c.imageOf === fingerprint(old.image));
      map.set(c.id, keep ? { ...c, image: old.image, imageOf: old.imageOf, imageOmitted: undefined } : c);
    }
    else map.set(c.id, { ...c, pos: freeSpot(silhouetteOf(mine), [...map.values()].map((x) => x.pos)) });
  }
  const types = new Map([...mine.cardTypes, ...incoming.cardTypes].map((x) => [x.id, x]));
  const merged = (incoming.gifts ?? []).reduce(setGift, mine);
  return { ...merged, cardTypes: [...types.values()].slice(0, MAX_CARD_TYPES), cards: [...map.values()].slice(0, 60) };
}
