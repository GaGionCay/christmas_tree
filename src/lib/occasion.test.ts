import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { TEMPLATES, applyTemplate, newTreeFrom } from '../data/templates';
import { sanitizeGeneratedTemplate, toTemplate } from './generatedTemplate';
import { decodeTree, encodeTree, sanitizeTree } from './share';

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

  it('is left alone by a generated template, which does not know about occasions', () => {
    const generated = toTemplate(sanitizeGeneratedTemplate({ name: 'x' }), 'ai-x');
    expect(applyTemplate({ ...tree, occasion: 'tet' }, generated, false, 'vi').occasion).toBe('tet');
  });
});
