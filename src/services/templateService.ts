/** AI template requests, and the templates kept in this browser. */
import { sanitizeGeneratedTemplate, type GeneratedTemplate, type Provider } from '../lib/generatedTemplate';
import { uid } from '../lib/id';
import type { Lang } from '../types';

export type GenerateError = 'no_keys' | 'rate_limited' | 'unavailable' | 'provider_error' | 'bad_request' | 'no_endpoint';
const CODES: GenerateError[] = ['no_keys', 'rate_limited', 'unavailable', 'provider_error', 'bad_request'];

export async function generateTemplate(prompt: string, lang: Lang): Promise<{ template: GeneratedTemplate; provider: Provider } | { error: GenerateError }> {
  let res: Response;
  try {
    res = await fetch('api/generate-template', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, lang }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch { return { error: 'unavailable' }; }
  // a static host without the function answers with its own error page
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: CODES.includes(data?.error) ? data.error : res.status === 404 || res.status === 405 ? 'no_endpoint' : 'unavailable' };
  if (!data?.provider) return { error: 'no_endpoint' };
  return { template: sanitizeGeneratedTemplate(data, lang, prompt), provider: data.provider };
}

export interface SavedTemplate extends GeneratedTemplate { id: string }

const KEY = 'merryconnect.v1.templates';
export const MAX_SAVED_TEMPLATES = 30;

export function loadTemplates(): SavedTemplate[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list)
      ? list.filter((x) => typeof x?.id === 'string').map((x) => ({ ...sanitizeGeneratedTemplate(x), id: x.id }))
      : [];
  } catch { return []; }
}

/** Newest first. Throws when the browser storage is full or blocked, or the library is full. */
export function saveTemplate(template: GeneratedTemplate): SavedTemplate[] {
  const old = loadTemplates();
  if (old.length >= MAX_SAVED_TEMPLATES) throw new Error('Template library is full');
  const list = [{ ...template, id: `ai-${uid()}` }, ...old];
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function removeTemplate(id: string): SavedTemplate[] {
  const list = loadTemplates().filter((x) => x.id !== id);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}
