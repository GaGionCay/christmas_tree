// @vitest-environment jsdom
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { Blob as NodeBlob } from 'node:buffer';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { handleGenerate } from '../../server/generateTemplate';
import { TEMPLATES, applyTemplate, emptyTree } from '../data/templates';
import { loadTemplates } from '../services/templateService';
import { buildScenery, buildTopper, dispose } from '../three/build';
import { ARCHETYPES, ARCHETYPE_IDS, matchArchetype, resolveArchetype, silhouetteOf } from './archetypes';
import { flatShapes, isPine } from './flat';
import { giftAt } from './gifts';
import type { TreePos } from '../types';
import { sanitizeGeneratedTemplate, toTemplate } from './generatedTemplate';
import { freeSpot, hidesFeature, hullRadius, pointOnTree, radiusAt } from './layout';
import { decodeTree, encodeTree, sanitizeTree } from './share';
import { TOPPER_PATHS, TOPPERS } from './toppers';

const others = ARCHETYPE_IDS.filter((id) => id !== 'classic_pine');
// jsdom's Blob cannot stream; link compression needs one that can
beforeAll(() => void vi.stubGlobal('Blob', NodeBlob));

describe('keyword to archetype', () => {
  it.each([
    ['cây thông máy móc', 'mechanical_gear'],
    ['phong cách cơ khí', 'mechanical_gear'],
    ['A steampunk robot', 'mechanical_gear'],
    ['lots of GEARS', 'mechanical_gear'],
    ['cay thong may moc', 'mechanical_gear'],
    ['tiệm bánh ngọt', 'pastry_cake'],
    ['bánh kem dâu', 'pastry_cake'],
    ['pastry tree', 'pastry_cake'],
    ['cupcakes!', 'pastry_cake'],
    ['kẹo ngọt', 'candy_spiral'],
    ['một chậu bonsai', 'minimal_bonsai'],
    ['cực quang trên tuyết', 'aurora_crystal'],
    ['a cake for my robot', 'pastry_cake'],
    ['người tuyết dễ thương', 'snowman'],
    ['A happy snowman', 'snowman'],
    ['3 cục tuyết chồng lên nhau', 'snowman'],
    ['nguoi tuyet', 'snowman'],
    ['quả cầu tuyết', 'snow_globe'],
    ['một cầu tuyết nhỏ', 'snow_globe'],
    ['a snow globe for mum', 'snow_globe'],
    ['nhà bánh gừng', 'gingerbread_house'],
    ['gingerbread', 'gingerbread_house'],
    ['ngôi nhà của tụi mình', 'gingerbread_house'],
    ['hoa anh đào', 'sakura_lantern'],
    ['sakura', 'sakura_lantern'],
    ['đèn lồng Hội An', 'sakura_lantern'],
    ['paper lanterns', 'sakura_lantern'],
    ['tháp quà', 'gift_tower'],
    ['chồng hộp quà nhiều màu', 'gift_tower'],
    ['a gift tower', 'gift_tower'],
    ['a minimalist snowman', 'snowman'],
  ])('%s → %s', (prompt, expected) => expect(matchArchetype(prompt)).toBe(expected));

  it.each(['một đêm ở Đà Lạt', 'có khi mình đi biển', 'pancake breakfast', 'gearbox', 'chúc may mắn', 'tuyết rơi', 'tặng chồng hộp quà', 'hộp quà dưới cây', ''])(
    'finds nothing in “%s”', (prompt) => expect(matchArchetype(prompt)).toBeNull());

  it('keeps a specific answer from the model and fills in for an unknown or generic one', () => {
    expect(resolveArchetype('candy_spiral', 'robot')).toBe('candy_spiral');
    for (const vague of ['classic_pine', 'spaceship', undefined, 5]) expect(resolveArchetype(vague, 'robot')).toBe('mechanical_gear');
    expect(resolveArchetype(undefined, 'snow')).toBe('classic_pine');
    for (const pine of ['cây thông phong cách Liên Minh', 'cay thong mua dong', 'a Hextech pine']) expect(resolveArchetype('mechanical_gear', pine)).toBe('classic_pine');
    expect(resolveArchetype('mechanical_gear', 'cây thông máy móc')).toBe('mechanical_gear');
  });

  it.each([
    ['cây thông với kiểu người tuyết', 'snowman'],
    ['cây thông kiểu nhà bánh gừng', 'gingerbread_house'],
    ['cay thong kieu qua cau tuyet', 'snow_globe'],
    ['a pine style sakura tree', 'sakura_lantern'],
    ['cây thông dạng tháp quà', 'gift_tower'],
  ])('puts the shape “%s” asks for ahead of the pine and of the model', (prompt, expected) => {
    for (const model of ['classic_pine', 'aurora_crystal', undefined]) expect(resolveArchetype(model, prompt)).toBe(expected);
  });
});

describe('generated template', () => {
  it('takes on the archetype look when the model missed the theme', () => {
    const out = sanitizeGeneratedTemplate({ archetype: 'classic_pine', foliageColor: '#146c43', accentColor: '#123456', topper: 'star' }, 'vi', 'cây bánh kem');
    expect([out.archetype, out.foliageColor, out.accentColor, out.topper]).toEqual(['pastry_cake', ARCHETYPES.pastry_cake.colors.foliage, '#123456', 'cherry']);
    expect(out.starterCards.map((c) => c.title)).toEqual(ARCHETYPES.pastry_cake.starters.vi);
  });

  it('keeps the choices of a model that understood', () => {
    const out = sanitizeGeneratedTemplate({ archetype: 'mechanical_gear', foliageColor: '#101010', topper: 'star', lighting: 'ice', starterCards: [{ title: 'Own' }] }, 'en', 'robot');
    expect([out.foliageColor, out.topper, out.lighting, out.starterCards[0].title]).toEqual(['#101010', 'star', 'ice', 'Own']);
    const tree = applyTemplate(emptyTree('en'), toTemplate(out, 'x'), true, 'en');
    expect([tree.archetype, tree.lights, sanitizeTree(tree).archetype]).toEqual(['mechanical_gear', 'ice', 'mechanical_gear']);
  });

  it('asks the model for an archetype and resolves its reply against the prompt', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ choices: [{ message: { content: '{"name":"T","archetype":"tree"}' } }] }));
    const res = await handleGenerate(new Request('http://x/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: 'bánh răng', lang: 'vi' }),
    }), { OPENROUTER_API_KEY: 'k' }, fetcher as unknown as typeof fetch);
    expect((await res.json()).archetype).toBe('mechanical_gear');
    const system = JSON.parse(fetcher.mock.calls[0][1].body as string).messages[0].content;
    for (const id of ARCHETYPE_IDS) expect(system).toContain(id);
  });

  it('keeps templates saved before archetypes as pines, whatever their name says', () => {
    localStorage.setItem('merryconnect.v1.templates', JSON.stringify([{ id: 'ai-1', name: 'Robot cake', silhouette: 'slim' }]));
    expect(loadTemplates().map((t) => [t.archetype, t.silhouette])).toEqual([['classic_pine', 'slim']]);
    localStorage.clear();
  });
});

describe.each([
  ['snowman', 'cây thông với kiểu người tuyết'],
  ['snow_globe', 'quả cầu tuyết'],
  ['gingerbread_house', 'kiểu nhà bánh gừng'],
  ['sakura_lantern', 'cây hoa anh đào'],
  ['gift_tower', 'tháp quà'],
] as const)('AI template for a %s', (id, prompt) => {
  const answer = {
    name: 'T', archetype: id, foliageColor: '#ffffff',
    customCardTypes: [{ id: 'a', label: 'Lời hứa', emoji: '🤝', color: '#123456' }],
    cards: [{ typeId: 'a', title: 'Một' }, { typeId: 'wish', title: 'Hai' }],
    giftBoxes: [{ surpriseType: 'heart', label: 'Ôm' }, { surpriseType: 'star' }],
  };

  it('passes server validation', async () => {
    const fetcher = vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
    const res = await handleGenerate(new Request('http://x/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, lang: 'vi' }),
    }), { OPENROUTER_API_KEY: 'k' }, fetcher as unknown as typeof fetch);
    const out = await res.json();
    expect([out.archetype, out.foliageColor, out.cards.length, out.giftBoxes.length]).toEqual([id, '#ffffff', 2, 2]);
    expect(sanitizeGeneratedTemplate(out, 'vi', prompt).archetype).toBe(id);
    // and the keywords alone are enough
    expect(sanitizeGeneratedTemplate({}, 'vi', prompt).archetype).toBe(id);
  });

  it('applies its cards and gift boxes once, and survives a share link', async () => {
    const tpl = toTemplate(sanitizeGeneratedTemplate(answer, 'vi', prompt), 'x');
    const tree = applyTemplate(emptyTree('vi'), tpl, false, 'vi');
    expect([tree.archetype, tree.cards.length, tree.cardTypes.length]).toEqual([id, 2, 1]);
    expect(tree.decor).toContain('gifts');
    expect(giftAt(tree, 0)).toMatchObject({ surprise: 'heart', label: 'Ôm' });
    expect(tree.cards.filter((c) => hidesFeature(id, c.pos))).toEqual([]);
    const again = applyTemplate(tree, tpl, false, 'vi');
    expect([again.cards, again.cardTypes, again.gifts]).toEqual([tree.cards, tree.cardTypes, tree.gifts]);
    expect((await decodeTree((await encodeTree(tree)).data)).archetype).toBe(id);
  });

  it('keeps hanging cards clear of its body', () => {
    const scenery = buildScenery(id, ['#ff0000', '#00ff00'], []);
    scenery.group.updateMatrixWorld(true);
    const body: THREE.Object3D[] = [];
    scenery.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) body.push(o); });
    const ray = new THREE.Raycaster();
    const buried: TreePos[] = [];
    for (let h = 0.02; h <= 0.86; h += 0.06) {
      for (let a = -3; a <= 3; a += 0.25) {
        const [x, y, z] = pointOnTree(id, { h, a }, 0.2);
        // looking in from outside: nothing may stand between there and the card
        const out = new THREE.Vector3(x, 0, z).normalize();
        ray.set(out.clone().multiplyScalar(5).setY(y), out.negate());
        const hit = ray.intersectObjects(body, false)[0];
        if (hit && hit.distance < 5 - Math.hypot(x, z) - 0.02) buried.push({ h: +h.toFixed(2), a: +a.toFixed(2) });
      }
    }
    expect(buried).toEqual([]);
    dispose(scenery.group);
  });
});

describe('legacy and saved trees', () => {
  it('defaults to a classic pine, keeping the silhouette', () => {
    for (const input of [{ version: 1, style: 'wood', cards: [] }, { version: 2, style: 'slim', archetype: 'volcano', cards: [] }]) {
      const tree = sanitizeTree(input);
      expect([tree.archetype, silhouetteOf(tree)]).toEqual(['classic_pine', input.style]);
    }
  });

  it('carries the archetype through a share link', async () => {
    const tree = { ...emptyTree('en'), archetype: 'candy_spiral' as const };
    expect((await decodeTree((await encodeTree(tree)).data)).archetype).toBe('candy_spiral');
  });

  it('goes back to a pine when a built-in template is applied', () => {
    expect(applyTemplate({ ...emptyTree('en'), archetype: 'pastry_cake' }, TEMPLATES[0], false, 'en').archetype).toBe('classic_pine');
  });
});

describe('3D and flat drawing', () => {
  const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffffff'];
  const all = ['baubles', 'ribbons', 'gifts', 'snowflakes'] as const;
  const meshes = (root: THREE.Object3D, name?: string) => {
    const found: THREE.Mesh[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh && (name === undefined || o.name === name)) found.push(o as THREE.Mesh); });
    return found;
  };

  it('keeps the pine as it was', () => {
    for (const [style, needles] of [['pine', 5200], ['slim', 3800], ['tiered', 5200], ['frosted', 5200]] as const) {
      expect((buildScenery(style, colors, []).foliage as THREE.InstancedMesh).count).toBe(needles);
    }
  });

  it.each(others)('builds a %s with its own body, ornaments and decorations', (kind) => {
    const bare = buildScenery(kind, colors, []);
    const full = buildScenery(kind, colors, [...all]);
    expect(meshes(bare.group).some((m) => (m as THREE.InstancedMesh).isInstancedMesh)).toBe(false);
    expect(meshes(bare.group, 'ornament')).toHaveLength(0);
    expect(meshes(full.group).length).toBeGreaterThan(meshes(bare.group).length + 20);
    const size = new THREE.Box3().setFromObject(full.group).getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(4);
    expect(size.y).toBeLessThan(6.5);
    // dimming is reversible
    const material = meshes(full.group)[0].material as THREE.MeshStandardMaterial;
    const before = material.color.getHex();
    full.setDim(0.4);
    expect(material.color.getHex()).not.toBe(before);
    full.setDim(1);
    expect(material.color.getHex()).toBe(before);
    dispose(bare.group);
    dispose(full.group);
  });

  it.each(others)('hangs cards of a %s within reach, over a smaller click surface', (kind) => {
    for (const h of [0, 0.25, 0.5, 0.75, 0.86]) {
      expect(radiusAt(kind, h)).toBeGreaterThan(0.15);
      expect(radiusAt(kind, h)).toBeLessThan(2.1);
    }
    expect(hullRadius(kind, 0)).toBeGreaterThan(hullRadius(kind, 1));
    expect(freeSpot(kind, []).h).toBeLessThan(0.86);
  });

  it('gives every archetype a different outline', () => {
    const outline = (id: (typeof others)[number]) => flatShapes(id, (x) => x, (y) => y).map((s) => s.d).join();
    expect(new Set(others.map(outline)).size).toBe(others.length);
    expect(others.every((id) => !isPine(id))).toBe(true);
  });

  it('has a shape for every topper', () => {
    HTMLCanvasElement.prototype.getContext = (() => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} })) as never;
    for (const { id } of TOPPERS) {
      expect(meshes(buildTopper(id, false)).length).toBeGreaterThan(0);
      expect(TOPPER_PATHS[id]).toMatch(/^M/);
    }
  });
});
