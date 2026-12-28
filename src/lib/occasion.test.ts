import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { TEMPLATES, applyTemplate, newTreeFrom } from '../data/templates';
import { sanitizeGeneratedTemplate, toTemplate } from './generatedTemplate';
import { decodeTree, encodeTree, sanitizeTree } from './share';
import { resolveOccasion } from './occasion';
import { LUCKY_WISHES, GIFT_SLOTS } from './gifts';
import { PEACH_PINK, matchArchetype } from './archetypes';
import { hullRadius, radiusAt } from './layout';

const template = (id: string) => TEMPLATES.find((t) => t.id === id)!;

describe('occasion on a tree', () => {
  const tree = seedTree('vi');

  it('is absent on trees that never had one, so old trees and links are unchanged', () => {
    expect('occasion' in sanitizeTree(tree)).toBe(false);
    for (const bad of ['noel', 'easter', 3, null]) expect('occasion' in sanitizeTree({ ...tree, occasion: bad })).toBe(false);
  });

  it('travels in a link', async () => {
    for (const occasion of ['newyear', 'tet'] as const) {
      const { data } = await encodeTree({ ...tree, occasion });
      expect((await decodeTree(data)).occasion).toBe(occasion);
    }
  });

  it('is set by the New Year template and cleared by a Noel one, keeping or replacing cards', () => {
    for (const replace of [false, true]) {
      const party = applyTemplate(tree, template('newyear'), replace, 'vi');
      expect(party.occasion).toBe('newyear');
      expect('occasion' in applyTemplate(party, template('classic'), replace, 'vi')).toBe(false);
    }
    expect(applyTemplate(tree, template('newyear'), false, 'vi').cards).toEqual(tree.cards);
    expect(newTreeFrom(tree, template('newyear'), 'vi').occasion).toBe('newyear');
  });

  it('is left alone by a generated template that names no holiday', () => {
    const generated = toTemplate(sanitizeGeneratedTemplate({ name: 'x' }), 'ai-x');
    expect(applyTemplate({ ...tree, occasion: 'tet' }, generated, false, 'vi').occasion).toBe('tet');
  });
});

describe('keyword fallback', () => {
  it.each([
    ['cây Tết có lì xì', 'tet'], ['cay tet co li xi', 'tet'], ['một chậu hoa mai', 'tet'], ['hoa đào ngày xuân', 'tet'],
    ['Lunar New Year party', 'tet'], ['giao thừa Tết Nguyên Đán', 'tet'],
    ['đếm ngược giao thừa', 'newyear'], ['dem nguoc giao thua', 'newyear'], ['New Year countdown', 'newyear'], ['ăn Tết Tây cùng nhau', 'newyear'],
    ['giáng sinh ấm áp', 'noel'], ['Christmas countdown', 'noel'],
    ['rước đèn Tết Trung Thu', undefined], ['pháo hoa lấp lánh', undefined], ['hoa anh đào', undefined], ['đêm Đà Lạt', undefined],
  ])('%s → %s', (prompt, occasion) => expect(resolveOccasion(undefined, prompt)).toBe(occasion));

  it('trusts the model for a new year, but not against words for Tết', () => {
    expect([resolveOccasion('newyear', 'a big party'), resolveOccasion('newyear', 'Tết sum vầy'), resolveOccasion('noel', 'đêm Đà Lạt'), resolveOccasion('noel'), resolveOccasion('easter')])
      .toEqual(['newyear', 'tet', undefined, 'noel', undefined]);
  });

  it('gives a Tết theme the blossom tree unless it asks for another', () => {
    const kind = (prompt: string, archetype?: string) => sanitizeGeneratedTemplate({ archetype }, 'vi', prompt).archetype;
    expect([kind('Tết sum vầy', 'classic_pine'), kind('Tết với đèn lồng'), kind('cây thông đón Tết'), kind('Tết kiểu người tuyết'), kind('hoa anh đào ngày Tết')])
      .toEqual(['blossom_tet', 'blossom_tet', 'classic_pine', 'snowman', 'sakura_lantern']);
    expect(matchArchetype('hoa anh đào')).toBe('sakura_lantern');
  });

  it('colours đào pink and mai yellow, and survives being read again', () => {
    const made = (prompt: string) => sanitizeGeneratedTemplate({}, 'vi', prompt);
    expect([made('cành đào ngày Tết').foliageColor, made('hoa mai ngày Tết').foliageColor]).toEqual([PEACH_PINK, '#f2b707']);
    const first = made('cành đào ngày Tết');
    expect(sanitizeGeneratedTemplate(first)).toMatchObject({ occasion: 'tet', archetype: 'blossom_tet', foliageColor: PEACH_PINK });
    expect(first.starterCards[0].message).toContain('Tết');
  });

  it('applies the holiday of a generated theme, and Christmas takes a Tết tree back to Noel', () => {
    const tpl = (prompt: string) => toTemplate(sanitizeGeneratedTemplate({}, 'vi', prompt), 'ai-x');
    const tree = seedTree('vi');
    for (const replace of [false, true]) expect(applyTemplate(tree, tpl('Tết sum vầy'), replace, 'vi').occasion).toBe('tet');
    expect(applyTemplate(tree, tpl('Tết sum vầy'), false, 'vi').cards).toEqual(tree.cards);
    expect('occasion' in applyTemplate({ ...tree, occasion: 'tet' }, tpl('đêm giáng sinh'), false, 'vi')).toBe(false);
  });
});

describe('Tết tree', () => {
  it('has a wish for every lì xì, and a template for mai and for đào', () => {
    expect(LUCKY_WISHES).toHaveLength(GIFT_SLOTS);
    for (const id of ['tet-mai', 'tet-dao']) {
      expect(applyTemplate(seedTree('vi'), template(id), false, 'vi')).toMatchObject({ occasion: 'tet', archetype: 'blossom_tet' });
    }
  });

  it('puts lì xì under a tree that had no presents, keeping the cards and any box already customised', () => {
    const bare = { ...seedTree('vi'), decor: [] };
    const out = applyTemplate(bare, template('tet-mai'), false, 'vi');
    expect([out.decor, out.cards, out.gifts]).toEqual([['gifts'], bare.cards, undefined]);
    const mine = [{ slot: 0, surprise: 'star' as const, note: 'Của mình' }];
    expect(applyTemplate({ ...bare, gifts: mine }, template('tet-dao'), false, 'vi').gifts).toEqual(expect.arrayContaining(mine));
  });

  it('hangs cards on the same canopy as the sakura', () => {
    for (const h of [0, 0.2, 0.5, 0.9]) {
      expect(radiusAt('blossom_tet', h)).toBe(radiusAt('sakura_lantern', h));
      expect(hullRadius('blossom_tet', h)).toBe(hullRadius('sakura_lantern', h));
    }
  });
});

describe('AI themes at Tết', () => {
  const asked = 'cây hoa anh đào, bên trên có các phong bao lì xì chứa lời chúc năm mới';
  const boxy = {
    archetype: 'sakura_lantern',
    starterCards: [{ category: 'wish', shape: 'gift', title: 'a' }, { category: 'wish', shape: 'ornament', title: 'b' }, { category: 'memory', shape: 'polaroid', title: 'c' }],
  };

  it('keeps Tết and hangs no gift boxes', () => {
    const out = sanitizeGeneratedTemplate(boxy, 'vi', asked);
    expect([out.occasion, out.archetype]).toEqual(['tet', 'sakura_lantern']);
    expect(out.starterCards.map((c) => c.shape)).toEqual(['envelope', 'envelope', 'polaroid']);
    const themed = sanitizeGeneratedTemplate({ cards: [{ typeId: 'wish', shape: 'gift', title: 'a' }] }, 'vi', 'Tết sum vầy');
    expect(themed.cards![0].shape).toBe('envelope');
  });

  it('leaves lucky cards as they are, and Christmas themes with their boxes', () => {
    expect(sanitizeGeneratedTemplate(boxy, 'vi', 'Tết treo thẻ lộc').starterCards[1].shape).toBe('ornament');
    expect(sanitizeGeneratedTemplate(boxy, 'vi', 'đêm giáng sinh').starterCards[0].shape).toBe('gift');
    expect(resolveOccasion(undefined, 'treo thẻ lộc cầu may')).toBe('tet');
  });
});
