/**
 * Schema guard for AI-generated tree templates, shared by the serverless function and the UI.
 * Its only runtime import is the equally plain archetype list: the function runs both in Node.
 */
import type { Archetype, LightColor, Shape, Topper, TreeStyle } from '../types.js';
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

export interface GeneratedTemplate {
  name: string;
  description: string;
  archetype: Archetype;
  /** Variant of a classic pine. */
  silhouette: TreeStyle;
  lighting: LightColor;
  foliageColor: string;
  lightColor: string;
  accentColor: string;
  topper: Topper;
  starterCards: StarterCard[];
}

export const MAX_PROMPT = 300;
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
  const starterCards: StarterCard[] = [];
  for (const raw of Array.isArray(t.starterCards) ? t.starterCards : []) {
    const c = obj(raw);
    const title = text(c.title, 80);
    if (!title) continue;
    const category = oneOf(c.category, CATEGORIES, 'wish');
    const card: StarterCard = { category, shape: oneOf(c.shape, SHAPES, DEFAULT_SHAPE[category]), title, message: text(c.message, 600) };
    if (category === 'invite') card.slots = (Array.isArray(c.slots) ? c.slots : []).map((s) => text(s, 60)).filter(Boolean).slice(0, 4);
    starterCards.push(card);
    if (starterCards.length >= MAX_STARTERS) break;
  }
  const archetype = resolveArchetype(t.archetype, prompt);
  const look = ARCHETYPES[archetype];
  // the model designed a different tree: its body colour and default star would hide the theme
  const overridden = archetype !== 'classic_pine' && oneOf(t.archetype, [archetype], 'classic_pine') !== archetype;
  const topper = oneOf(t.topper, TOPPER_IDS, look.topper);
  const lighting = oneOf(t.lighting, LIGHTING, look.lighting);
  return {
    name: text(t.name, 40, lang === 'vi' ? 'Mẫu mới' : 'New template'),
    description: text(t.description, 120),
    archetype,
    silhouette: oneOf(t.silhouette, SILHOUETTES, 'pine'),
    foliageColor: hex(overridden ? undefined : t.foliageColor, look.colors.foliage),
    lightColor: hex(t.lightColor, look.colors.lights),
    accentColor: hex(t.accentColor, look.colors.ornaments),
    lighting,
    topper: overridden && topper === 'star' ? look.topper : topper,
    starterCards: starterCards.length ? starterCards : fallbackStarters(archetype, lang),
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
    starters: g.starterCards.map((c) => ({
      category: c.category, shape: c.shape, title: pair(c.title), message: pair(c.message), slots: c.slots?.map(pair),
    })),
  };
}
