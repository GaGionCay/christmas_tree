import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleGenerate, type Env } from '../../server/generateTemplate';
import { TEMPLATES, applyTemplate, newTreeFrom, emptyTree } from '../data/templates';
import { sanitizeGeneratedTemplate, toTemplate } from './generatedTemplate';
import { sanitizeTree } from './share';
import { TOPPERS } from './toppers';
import { giftAt, setGift } from './gifts';
import type { Tree } from '../types';
import { TOPPER_IDS } from './generatedTemplate';

describe('generated template schema', () => {
  it('replaces bad colours and enums with safe defaults and drops unknown fields', () => {
    const out = sanitizeGeneratedTemplate({
      name: `  Snow\u0000 ${'x'.repeat(100)}`, silhouette: 'cube', foliageColor: 'red', lightColor: '#ABCDEF',
      accentColor: 'url(javascript:1)', topper: 'skull', script: '<x>',
      starterCards: [
        { category: 'voucher', shape: 'bomb', title: 'A', message: 5, image: 'data:x' },
        { category: 'invite', title: 'B', slots: ['one', 2, ''] },
        { title: '' }, null,
        ...Array.from({ length: 10 }, () => ({ title: 'more' })),
      ],
    });
    expect(Object.keys(out).sort()).toEqual(['accentColor', 'archetype', 'description', 'foliageColor', 'lightColor', 'lighting', 'name', 'silhouette', 'starterCards', 'topper']);
    expect([out.silhouette, out.foliageColor, out.lightColor, out.accentColor, out.topper]).toEqual(['pine', '#146c43', '#abcdef', '#c8102e', 'star']);
    expect(out.name).toHaveLength(40);
    expect(out.name).not.toContain('\u0000');
    expect(out.starterCards).toHaveLength(6);
    expect(out.starterCards[0]).toEqual({ category: 'wish', shape: 'envelope', title: 'A', message: '' });
    expect(out.starterCards[1].slots).toEqual(['one']);
  });

  it.each([null, 'text', [], {}])('always yields a usable template (%j)', (input) => {
    const tree = newTreeFrom(emptyTree('en'), toTemplate(sanitizeGeneratedTemplate(input, 'en'), 'x'), 'en');
    expect(sanitizeTree(tree).cards).toHaveLength(1);
    expect(tree.colors).toEqual({ foliage: '#146c43', lights: '#ffc56b', ornaments: '#c8102e' });
  });

  it('offers the same toppers as the app', () => {
    expect([...TOPPER_IDS].sort()).toEqual(TOPPERS.map((x) => x.id).sort());
    expect(TEMPLATES.every((t) => TOPPER_IDS.includes(t.look.topper))).toBe(true);
  });
});

describe('provider fallback', () => {
  const keys: Env = { OPENROUTER_API_KEY: 'or-key', GEMINI_API_KEY: 'g-key', OPENROUTER_MODEL: 'some/model', GEMINI_MODEL: 'gem' };
  const template = JSON.stringify({ name: 'T', silhouette: 'wood' });
  const openOk = () => Response.json({ choices: [{ message: { content: `\`\`\`json\n${template}\n\`\`\`` } }] });
  const geminiOk = () => Response.json({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: template }] } }] });
  const status = (code: number) => () => new Response('secret upstream detail', { status: code });

  const run = async (answers: (() => Response)[], env = keys, body: unknown = { prompt: 'snow', lang: 'en' }) => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => answers[fetcher.mock.calls.length - 1]());
    const res = await handleGenerate(new Request('http://x/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), env, fetcher as unknown as typeof fetch);
    return { status: res.status, body: await res.json(), fetcher };
  };

  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('uses OpenRouter first, with the configured model', async () => {
    const out = await run([openOk]);
    expect([out.status, out.body.provider, out.body.silhouette]).toEqual([200, 'openrouter', 'wood']);
    expect(out.fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = out.fetcher.mock.calls[0];
    expect(url).toContain('openrouter.ai');
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'some/model', reasoning: { enabled: false } });
  });

  it.each([
    ['429', status(429)], ['402', status(402)], ['500', status(500)], ['503', status(503)],
    ['a timeout', () => { throw new DOMException('slow', 'TimeoutError'); }],
    ['a network error', () => { throw new TypeError('fetch failed'); }],
    ['an error inside a 200', () => Response.json({ error: { code: 429 } })],
    ['a reply that is not JSON', () => Response.json({ choices: [{ message: { content: 'sorry' } }] })],
  ] as [string, () => Response][])('falls back to Gemini on %s', async (_, first) => {
    const out = await run([first, geminiOk]);
    expect([out.status, out.body.provider, out.body.name]).toEqual([200, 'gemini', 'T']);
    const [url, init] = out.fetcher.mock.calls[1];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gem:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('g-key');
  });

  it('asks again without the reasoning setting when a model refuses it', async () => {
    const out = await run([status(400), openOk]);
    expect([out.status, out.body.provider]).toEqual([200, 'openrouter']);
    expect(JSON.parse(out.fetcher.mock.calls[1][1].body as string)).not.toHaveProperty('reasoning');
  });

  it.each([400, 401, 403])('does not fall back on %i, and hides the upstream reply', async (code) => {
    const out = await run([status(code), status(code)]);
    expect([out.status, out.body]).toEqual([502, { error: 'provider_error' }]);
    expect(out.fetcher.mock.calls.every(([url]) => url.includes('openrouter.ai'))).toBe(true);
  });

  it('reports when both fail', async () => {
    expect((await run([status(500), status(429)])).body).toEqual({ error: 'rate_limited' });
    expect((await run([status(429), status(500)])).body).toEqual({ error: 'unavailable' });
  });

  it('works with a single key and says so when there is none', async () => {
    expect((await run([geminiOk], { GEMINI_API_KEY: 'g' })).body.provider).toBe('gemini');
    const none = await run([], {});
    expect([none.status, none.body]).toEqual([503, { error: 'no_keys' }]);
    expect((await run([], { AI_TEMPLATE_MOCK: '1' })).body.provider).toBe('mock');
  });

  it('rejects empty, oversized and non-JSON requests without calling a provider', async () => {
    for (const body of [{}, { prompt: '  ' }, { prompt: 'x'.repeat(301) }]) expect((await run([], keys, body)).status).toBe(400);
    const plain = await handleGenerate(new Request('http://x/api', { method: 'POST', body: '{"prompt":"a"}' }), keys);
    expect(plain.status).toBe(415);
  });
});

describe('themed card types and cards', () => {
  const champion = (id: string, label: string) => ({ id, label, emoji: '⚔️', color: '#C89B3C' });
  const reply = {
    name: 'Hextech', treeTitle: 'Cây Liên Minh', foliageColor: '#0a1428', accentColor: '#c89b3c',
    customCardTypes: [champion('yasuo', 'Yasuo'), champion('lux', 'Lux'), champion('teemo', 'Teemo')],
    cards: [
      { typeId: 'yasuo', title: 'Gió', message: 'Hasagi!', from: 'Yasuo' },
      { typeId: 'lux', title: 'Sáng', message: 'Toả sáng nhé', sender: 'Lux' },
      { typeId: 'teemo', title: 'Nấm', message: 'Coi chừng', from: 'Teemo' },
    ],
  };
  const themed = (input: unknown = reply) => sanitizeGeneratedTemplate(input, 'vi');
  const template = (input?: unknown) => toTemplate(themed(input), 'x');

  it('parses the types and cards, and stays the same when sanitized again', () => {
    const out = themed();
    expect(out.customCardTypes).toMatchObject([{ name: 'Yasuo', icon: '⚔️', color: '#c89b3c' }, { name: 'Lux' }, { name: 'Teemo' }]);
    expect(out.cards!.map((c) => c.typeId)).toEqual(out.customCardTypes!.map((x) => x.id));
    expect(out.cards![1]).toMatchObject({ title: 'Sáng', from: 'Lux', shape: 'envelope' });
    expect(out.starterCards).toEqual([]);
    expect(themed(out)).toEqual(out);
    expect(themed(JSON.parse(JSON.stringify(out)))).toEqual(out);
  });

  it('bounds counts, colours and lengths', () => {
    const out = themed({
      customCardTypes: [null, { label: '' }, ...Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, label: `Type ${i} ${'x'.repeat(50)}`, emoji: '🎄'.repeat(20), color: 'red' }))],
      cards: Array.from({ length: 50 }, () => ({ typeId: '0', title: 't'.repeat(200), message: 'm'.repeat(900), from: 'f'.repeat(90), shape: 'bomb' })),
    });
    expect([out.customCardTypes!.length, out.cards!.length]).toEqual([8, 20]);
    expect(out.customCardTypes![0]).toMatchObject({ icon: '🏷️', color: '#c89b3c' });
    expect(out.customCardTypes![0].name.length).toBeLessThanOrEqual(24);
    expect([out.cards![0].title.length, out.cards![0].message.length, out.cards![0].from.length]).toEqual([80, 600, 40]);
    // every type still has a card
    expect(out.customCardTypes!.every((x) => out.cards!.some((c) => c.typeId === x.id))).toBe(true);
  });

  it('repairs invalid type references and gives every type a card', () => {
    const out = themed({
      customCardTypes: reply.customCardTypes,
      cards: [{ typeId: 'nobody', title: 'A' }, { typeId: 'YASUO', title: 'B' }, { typeId: 'lời chúc', title: 'C' }],
    });
    const [yasuo, lux, teemo] = out.customCardTypes!.map((x) => x.id);
    expect(out.cards!.map((c) => [c.title, c.typeId])).toEqual([['A', lux], ['B', yasuo], ['C', 'wish'], ['Teemo', teemo]]);
    const extra = themed({ customCardTypes: [reply.customCardTypes[0]], cards: [{ typeId: 'yasuo', title: 'A' }, { typeId: 'zed', title: 'B' }] });
    expect(extra.cards![1].typeId).toBe('wish');
  });

  it('falls back to starter cards without custom types, and takes asked-for built-in cards', () => {
    const plain = themed({ starterCards: [{ title: 'Own' }], cards: [] });
    expect(plain).not.toHaveProperty('cards');
    expect(plain).not.toHaveProperty('customCardTypes');
    expect(toTemplate(plain, 'x').addsCards).toBe(false);
    const wishes = themed({ cards: Array.from({ length: 7 }, (_, i) => ({ typeId: 'wish', title: `W${i}` })) });
    expect(wishes.cards).toHaveLength(7);
    expect(wishes).not.toHaveProperty('customCardTypes');
  });

  it('adds the types and cards to the current tree once, keeping what is there', () => {
    const mine = { ...newTreeFrom(emptyTree('vi'), TEMPLATES[0], 'vi'), title: 'Cây của An', fromName: 'An' };
    const tree = applyTemplate(mine, template(), false, 'vi');
    expect(tree.cards.slice(0, mine.cards.length)).toEqual(mine.cards);
    const added = tree.cards.slice(mine.cards.length);
    expect(added.map((c) => c.from)).toEqual(['Yasuo', 'Lux', 'Teemo']);
    expect(added.map((c) => c.category)).toEqual(tree.cardTypes.map((x) => x.id));
    expect(new Set(tree.cards.map((c) => `${c.pos.h},${c.pos.a}`)).size).toBe(tree.cards.length);
    expect(tree.title).toBe('Cây của An');
    const again = applyTemplate(tree, template(), false, 'vi');
    expect([again.cards, again.cardTypes]).toEqual([tree.cards, tree.cardTypes]);
    const saved = sanitizeTree(JSON.parse(JSON.stringify(tree)));
    expect(saved.cards.map((c) => c.category)).toEqual(tree.cards.map((c) => c.category));
  });

  it('creates a new tree with them, within the tree limits', () => {
    const tree = newTreeFrom(emptyTree('vi'), template(), 'vi');
    expect([tree.title, tree.cardTypes.length, tree.cards.length]).toEqual(['Cây Liên Minh', 3, 3]);
    const full = {
      ...emptyTree('vi'),
      cardTypes: Array.from({ length: 20 }, (_, i) => ({ id: `t${i}`, name: `${i}`, icon: '⭐', color: '#000000' })),
      cards: Array.from({ length: 59 }, (_, i) => ({ ...tree.cards[0], id: `c${i}`, category: 'wish', title: `${i}` })),
    };
    const out = applyTemplate(full, template(), false, 'vi');
    expect([out.cardTypes.length, out.cards.length, out.cards.at(-1)!.category]).toEqual([20, 60, 'wish']);
  });
});

describe('gift boxes from a prompt', () => {
  const prompt = 'ở dưới cây thông sẽ có hộp quà và khi mở ra sẽ có hình trái tim pop up';
  const gen = (input: unknown, text = prompt) => sanitizeGeneratedTemplate(input, 'vi', text);

  it('bounds the boxes and drops unsafe values', () => {
    const out = gen({
      giftBoxes: [
        null, { surpriseType: 'HEART', label: `Ôm\u0000 ${'x'.repeat(60)}`, note: 'n'.repeat(900), boxColor: '#AABBCC', ribbonColor: 'red', script: 'x' },
        ...Array.from({ length: 10 }, () => ({ surpriseType: 'star' })),
      ],
    }, '');
    expect(out.giftBoxes).toHaveLength(6);
    expect(Object.keys(out.giftBoxes![0]).sort()).toEqual(['boxColor', 'label', 'note', 'surpriseType']);
    expect(out.giftBoxes![0]).toMatchObject({ surpriseType: 'heart', boxColor: '#aabbcc' });
    expect([out.giftBoxes![0].label!.length, out.giftBoxes![0].note!.length]).toEqual([30, 200]);
    expect(out.giftBoxes![0].label).not.toContain('\u0000');
    expect(gen(out, '')).toEqual(out);
  });

  it.each([
    [prompt, ['heart']],
    ['hộp quà mở ra trái tym', ['heart']],
    ['gift boxes under the tree with a star and snowflakes inside', ['star', 'snowflake']],
    ['cây thông có ngôi sao trên đỉnh, đèn lấp lánh, hộp quà khi mở ra có pháo hoa', ['sparkle']],
    ['a star topper, pop-up hearts', ['heart']],
    ['a snowy night with hearts', undefined],
    ['hộp quà dưới cây', undefined],
  ])('falls back to the words of “%s”', (text, kinds) => {
    expect(gen({}, text).giftBoxes?.map((b) => b.surpriseType)).toEqual(kinds);
  });

  it('repairs an unknown surprise from the prompt, keeping the rest of the box', () => {
    expect(gen({ giftBoxes: [{ surpriseType: 'bomb', label: 'Ôm' }] }).giftBoxes).toEqual([{ surpriseType: 'heart', label: 'Ôm' }]);
    expect(gen({ giftBoxes: [{ surpriseType: 'bomb' }] }, 'một cái cây')).not.toHaveProperty('giftBoxes');
  });

  it('reaches the reply of the endpoint when the model leaves the boxes out', async () => {
    const res = await handleGenerate(new Request('http://x/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: 'hộp quà trái tym', lang: 'vi' }),
    }), { AI_TEMPLATE_MOCK: '1' });
    expect((await res.json()).giftBoxes).toEqual([{ surpriseType: 'heart' }]);
  });

  const reply = {
    cards: [{ typeId: 'wish', title: 'Chúc' }],
    giftBoxes: [{ surpriseType: 'heart', label: 'Ôm', boxColor: '#e5395a', ribbonColor: '#ffffff' }, { surpriseType: 'heart' }, { surpriseType: 'heart' }, { surpriseType: 'heart' }],
  };
  const tpl = () => toTemplate(gen(reply), 'x');
  const mine = () => setGift({ ...newTreeFrom(emptyTree('vi'), TEMPLATES[0], 'vi'), decor: ['baubles'] }, { slot: 0, surprise: 'star', note: 'Của mình' });
  const kinds = (t: Tree) => Array.from({ length: 6 }, (_, i) => giftAt(t, i));

  it('attaches cards and boxes once, keeping the user’s own box', () => {
    const before = mine();
    const tree = applyTemplate(before, tpl(), false, 'vi');
    expect(tree.cards).toHaveLength(before.cards.length + 1);
    expect(tree.decor).toEqual(['baubles', 'gifts']);
    expect(giftAt(tree, 0)).toEqual(before.gifts![0]);
    expect(kinds(tree).filter((b) => b.surprise === 'heart')).toHaveLength(4);
    expect(kinds(tree).filter((b) => b.label === 'Ôm')).toMatchObject([{ color: '#e5395a', ribbon: '#ffffff' }]);
    const again = applyTemplate(tree, tpl(), false, 'vi');
    expect([again.cards, again.gifts]).toEqual([tree.cards, tree.gifts]);
    expect(sanitizeTree(JSON.parse(JSON.stringify(tree))).gifts).toEqual(tree.gifts);
  });

  it('puts them under a new tree, and leaves a full set of custom boxes alone', () => {
    expect(newTreeFrom(emptyTree('vi'), tpl(), 'vi').gifts?.some((b) => b.label === 'Ôm')).toBe(true);
    const full = [0, 1, 2, 3, 4, 5].reduce((t, slot) => setGift(t, { slot, surprise: 'star', note: `${slot}` }), mine());
    expect(applyTemplate(full, tpl(), false, 'vi').gifts).toEqual(full.gifts);
  });

  it('leaves boxes alone for a template without them', () => {
    const out = gen({ name: 'Cũ' }, 'tuyết');
    expect(out).not.toHaveProperty('giftBoxes');
    const before = mine();
    const tree = applyTemplate(before, toTemplate(out, 'x'), false, 'vi');
    expect([tree.gifts, tree.decor]).toEqual([before.gifts, before.decor]);
    expect(newTreeFrom(emptyTree('vi'), toTemplate(out, 'x'), 'vi')).not.toHaveProperty('gifts');
  });
});
