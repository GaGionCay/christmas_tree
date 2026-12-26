import type { Card, CardType, Decor, Tree, TreeColors } from '../types';
import { BUILTIN_TYPES, MAX_CARD_TYPES, isBuiltin } from './cardTypes';
import { isHex } from './colors';
import { TOPPERS } from './toppers';
import { clamp, freeSpot } from './layout';
import { uid } from './id';
import { BUNDLED_PHOTOS } from './photos';
import { MAX_MEDIA_CHARS } from './media';
import { validDuration } from './audioDuration';

export const DECOR: readonly Decor[] = ['baubles', 'ribbons', 'gifts', 'snowflakes'];
/** Longer links get truncated by some chat apps. */
export const COMFORTABLE_LINK = 8000;
export const MAX_LINK_DATA = 200_000;

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;
const str = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Only https and inline data of the expected media type survive an import. */
export function safeMedia(v: unknown, kind: 'image' | 'audio'): string | undefined {
  if (typeof v !== 'string') return undefined;
  if (kind === 'image' && Object.hasOwn(BUNDLED_PHOTOS, v)) return v;
  if (v.startsWith(`data:${kind}/`) && v.length <= MAX_MEDIA_CHARS) return v;
  if (/^https:\/\/\S+$/i.test(v) && v.length < 2000) return v;
  return undefined;
}

/**
 * The single audio of a card. A file that lists several (`audio` or `audios` as a list)
 * keeps `audio` when it is one string, else the last usable entry.
 */
function audioOf(c: Record<string, unknown>): string | undefined {
  const list = [c.audios, c.audio].flat();
  for (let i = list.length - 1; i >= 0; i--) {
    const found = safeMedia(list[i], 'audio');
    if (found) return found;
  }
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

/** Validates untrusted JSON (imported file, shared link, old localStorage) into a Tree. */
export function sanitizeTree(input: unknown): Tree {
  const t = obj(input);
  if (!Array.isArray(t.cards)) throw new Error('Not a MerryConnect tree file');
  if (typeof t.version === 'number' && t.version > 2) throw new Error('This tree was made with a newer version of MerryConnect');
  const style = oneOf(t.style, ['pine', 'frosted', 'wood', 'slim', 'tiered'] as const, 'pine');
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
        : freeSpot(style, cards.map((x) => x.pos));
    let alt: Card['alt'];
    if (c.alt) {
      const a = obj(c.alt);
      const pick = (v: unknown) => ({ title: str(obj(v).title, 80), message: str(obj(v).message, 2000) });
      alt = { en: pick(a.en), vi: pick(a.vi) };
    }
    // older trees had 'voucher' cards: they become ordinary wishes, keeping text, photo and audio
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
    const audio = audioOf(c);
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
      image: safeMedia(c.image, 'image'),
      audio,
      durationSec: audio ? validDuration(c.durationSec) : undefined,
      audioOmitted: (c.audioOmitted === true && !audio) || undefined,
      pos,
      alt,
    });
  }
  return {
    version: 2,
    id: str(t.id, 40) || uid(),
    title: str(t.title, 60, 'Our Christmas Tree'),
    forName: str(t.forName, 40),
    fromName: str(t.fromName, 40),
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

/** Uploaded photos and recordings are too large for a URL, so links carry https media only. */
export async function encodeTree(tree: Tree): Promise<{ data: string; droppedMedia: number; droppedAudio: number }> {
  let droppedMedia = 0;
  let droppedAudio = 0;
  const keep = (v?: string) => {
    if (v?.startsWith('data:')) { droppedMedia++; return undefined; }
    return v;
  };
  const cards = tree.cards.map((c) => {
    const audio = keep(c.audio);
    const lost = !!c.audio && !audio;
    if (lost) droppedAudio++;
    return { ...c, image: keep(c.image), audio, durationSec: audio ? c.durationSec : undefined, audioOmitted: lost || c.audioOmitted };
  });
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify({ ...tree, cards })), new CompressionStream('deflate-raw'));
  return { data: toB64Url(bytes), droppedMedia, droppedAudio };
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
      // the length travels with the audio it was measured on
      const { audio, durationSec } = c.audio ? c : old;
      map.set(c.id, { ...c, image: c.image ?? old.image, audio, durationSec, audioOmitted: audio ? undefined : c.audioOmitted });
    }
    else map.set(c.id, { ...c, pos: freeSpot(mine.style, [...map.values()].map((x) => x.pos)) });
  }
  const types = new Map([...mine.cardTypes, ...incoming.cardTypes].map((x) => [x.id, x]));
  return { ...mine, cardTypes: [...types.values()].slice(0, MAX_CARD_TYPES), cards: [...map.values()].slice(0, 60) };
}
