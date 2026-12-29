/**
 * Image generation for the finished tree.
 *  1. renderLocalSnapshot: offscreen WebGL render with bloom (always available, fully client side).
 *  2. An optional adapter that sends that snapshot to an external AI / 3D render API.
 */
import type { Tree } from '../types';
import { pointOnTree } from '../lib/layout';
import { foliageColor, lightColors, ornamentColors } from '../lib/colors';
import { TOPPER_PATHS } from '../lib/toppers';
import { typeColors } from '../lib/cardTypes';
import { ARCHETYPES, silhouetteOf } from '../lib/archetypes';
import { flatShapes, flatTones, hasPot, isPine } from '../lib/flat';
import { occasionLook } from '../lib/occasion';
import { tetHang } from '../lib/hanging';
import { isLixi } from '../lib/gifts';

export type Angle = 'front' | 'threeQuarter' | 'hero' | 'closeup';
export interface SnapshotOptions { angle: Angle; frame: boolean; unlocked: boolean; photos?: boolean }

const W = 1600;
const H = 2000;
const ANGLES: Record<Angle, { az: number; y: number; dist: number; look: number }> = {
  front: { az: 0, y: 3, dist: 11.5, look: 2.7 },
  threeQuarter: { az: 0.6, y: 4.2, dist: 11.5, look: 2.6 },
  hero: { az: -0.35, y: 0.9, dist: 11, look: 3 },
  closeup: { az: 0.2, y: 3.2, dist: 7, look: 2.7 },
};

const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'));

function decorate(ctx: CanvasRenderingContext2D, tree: Tree) {
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.7);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(3,7,18,0.6)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,212,121,0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(44, 44, W - 88, H - 88);
  ctx.lineWidth = 2;
  ctx.strokeRect(62, 62, W - 124, H - 124);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffe4a8';
  ctx.font = 'italic 600 78px Georgia, "Times New Roman", serif';
  ctx.fillText(tree.title, W / 2, 170, W - 220);
  const names = [tree.fromName, tree.forName].filter(Boolean).join('  ♥  ');
  ctx.fillStyle = '#e8eefc';
  ctx.font = '42px Georgia, "Times New Roman", serif';
  if (names) ctx.fillText(names, W / 2, H - 150, W - 220);
  ctx.font = '30px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#9fb0d0';
  ctx.fillText(`MerryConnect · ${new Date().getFullYear()}`, W / 2, H - 100);
  ctx.shadowBlur = 0;
}

export async function renderLocalSnapshot(tree: Tree, opts: SnapshotOptions): Promise<Blob> {
  // loaded on demand, which keeps three.js out of the first download on a phone
  const [THREE, { addEnvironment, buildHanging, buildLights, buildScenery, buildTopper, dispose, skyTexture }, { createComposer }] =
    await Promise.all([import('three'), import('../three/build'), import('../three/postfx')]);
  const canvas = document.createElement('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(1);
  gl.setSize(W, H, false);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = skyTexture(tree.occasion);
  addEnvironment(scene, tree.occasion);
  const scenery = buildScenery(silhouetteOf(tree), ornamentColors(tree), tree.decor, tree.colors?.foliage, [], tree.occasion === 'tet', { lixi: isLixi(tree), slots: tree.giftSlots });
  const lights = buildLights(silhouetteOf(tree), lightColors(tree));
  const hanging = buildHanging(silhouetteOf(tree), tree.cards, typeColors(tree), opts.photos !== false, tree.occasion, tree.boxes);
  await hanging.ready;
  // every card lit: in a picture to keep, a fully opened tree must not come out dimmed
  hanging.update(0.4, { opened: new Set(), openMode: false, focusId: null, hoverId: null });
  scenery.gifts.update([], false, true);
  scene.add(scenery.group, scenery.gifts.group, lights.object, hanging.group, buildTopper(tree.topper, !opts.unlocked));
  const a = ANGLES[opts.angle];
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100);
  camera.position.set(Math.sin(a.az) * a.dist, a.y, Math.cos(a.az) * a.dist);
  camera.lookAt(0, a.look, 0);
  const composer = createComposer(gl, scene, camera, W, H);
  composer.setSize(W, H);
  try {
    composer.render();
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);
    if (opts.frame) decorate(ctx, tree);
    return await toBlob(out);
  } finally {
    dispose(scene);
    (scene.background as import('three').Texture).dispose();
    composer.passes.forEach((p) => p.dispose());
    composer.dispose();
    gl.dispose();
    gl.forceContextLoss();
  }
}

/** Flat illustration used when WebGL is unavailable. */
export async function renderFlatSnapshot(tree: Tree, frame: boolean): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  const [top, middle] = occasionLook(tree.occasion).sky;
  sky.addColorStop(0, top); sky.addColorStop(1, middle);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const px = (x: number) => W / 2 + x * 300;
  const py = (y: number) => H - 270 - y * 290;
  ctx.fillStyle = foliageColor(tree);
  const shape = silhouetteOf(tree);
  const wide = shape === 'slim' ? 0.68 : 1;
  if (!isPine(shape)) {
    const tone = flatTones(foliageColor(tree), ornamentColors(tree)[0]);
    for (const s of flatShapes(shape, px, py)) {
      ctx.fillStyle = tone[s.fill];
      ctx.fill(new Path2D(s.d));
    }
  } else for (let i = 0; i < 4; i++) {
    const base = 0.6 + i;
    ctx.beginPath();
    ctx.moveTo(px((-2 + i * 0.4) * wide), py(base)); ctx.lineTo(px((2 - i * 0.4) * wide), py(base)); ctx.lineTo(px(0), py(base + 1.7 - i * 0.1));
    ctx.fill();
  }
  if (hasPot(shape)) {
    ctx.fillStyle = '#7a1f2b';
    ctx.fillRect(px(-0.4), py(0.6), 240, 170);
  }
  const dot = (x: number, y: number, r: number, color: string) => {
    ctx.shadowColor = ctx.fillStyle = color;
    ctx.shadowBlur = r * 2;
    ctx.beginPath(); ctx.arc(px(x), py(y), r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  };
  const balls = ornamentColors(tree), bulbs = lightColors(tree);
  for (let i = 0; i < 60; i++) {
    const [x, y, z] = pointOnTree(shape, { h: i / 64, a: i * 1.25 }, -0.02);
    if (z >= 0) dot(x, y, 9, bulbs[i % bulbs.length]);
  }
  if (tree.decor.includes('baubles')) {
    for (let i = 0; i < 26; i++) {
      const [x, y, z] = pointOnTree(shape, { h: 0.04 + (i / 26) * 0.82, a: i * 2.39996 + 1 }, 0);
      if (z >= -0.2) dot(x, y, 22, balls[i % balls.length]);
    }
  }
  ctx.save();
  ctx.translate(px(0), py(5.1));
  ctx.scale(2, 2);
  ctx.fillStyle = '#ffd479';
  ctx.fill(new Path2D(TOPPER_PATHS[tree.topper]));
  ctx.restore();
  const colors = typeColors(tree);
  for (const card of tree.cards) {
    const [x, y, z] = pointOnTree(shape, card.pos);
    if (z < -0.3) continue;
    ctx.shadowColor = ctx.fillStyle = colors[card.category];
    ctx.shadowBlur = 40;
    const hang = tetHang(card.shape, tree.occasion, tree.boxes);
    ctx.beginPath();
    if (hang) {
      const w = hang === 'lixi' ? 56 : 46, h = hang === 'lixi' ? 76 : 92;
      ctx.shadowBlur = 12;
      ctx.fillStyle = hang === 'lixi' ? '#b50f22' : '#d9a02c';
      ctx.strokeStyle = hang === 'lixi' ? '#d9a02c' : '#b50f22';
      ctx.lineWidth = 6;
      ctx.rect(px(x) - w / 2, py(y) - h / 2, w, h);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.arc(px(x), py(y), 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  if (frame) decorate(ctx, tree);
  return toBlob(c);
}

export interface TreeRenderRequest {
  snapshot: Blob;
  prompt: string;
  scene: { archetype: string; style: string; palette: string; lights: string; topper: string; hangingItems: { category: string; shape: string }[] };
}
export interface TreeRenderAdapter {
  name: string;
  isConfigured(): boolean;
  /** Resolves to an image Blob. */
  render(req: TreeRenderRequest): Promise<Blob>;
}

/** Card titles, messages, names and photos are deliberately left out of the request. */
export function buildRenderRequest(tree: Tree, snapshot: Blob): TreeRenderRequest {
  const styles = { pine: 'lush pine', frosted: 'snow-frosted pine', wood: 'minimalist wooden branch', slim: 'slim elegant pine', tiered: 'layered tiered pine' };
  const kind = tree.archetype === 'blossom_tet' ? ARCHETYPES.blossom_tet.brief : tree.archetype === 'classic_pine' ? `${styles[tree.style]} Christmas tree` : `Christmas tree shaped as ${ARCHETYPES[tree.archetype].brief}, decorated`;
  return {
    snapshot,
    prompt: `A cozy photorealistic 3D render of a ${kind} with ${tree.colors?.ornaments ?? tree.palette} ornaments, ${tree.colors?.lights ?? tree.lights} fairy lights${tree.colors?.foliage ? `, ${tree.colors.foliage} foliage` : ''} and a ${tree.topper} topper, hung with small glowing keepsakes, on a starry navy winter night, warm golden bokeh, cinematic lighting. Keep the composition of the reference image.`,
    scene: {
      archetype: tree.archetype, style: tree.style, palette: tree.palette, lights: tree.lights, topper: tree.topper,
      hangingItems: tree.cards.map((c) => ({ category: c.category, shape: c.shape })),
    },
  };
}

/**
 * Default HTTP adapter. POSTs multipart {image, prompt, scene}; accepts either an image response
 * or JSON {imageUrl} / {imageBase64}. Replace this object to target a specific vendor.
 */
export const httpRenderAdapter: TreeRenderAdapter = {
  name: 'http',
  isConfigured: () => !!import.meta.env.VITE_RENDER_API_URL,
  async render(req) {
    const body = new FormData();
    body.append('image', req.snapshot, 'tree.png');
    body.append('prompt', req.prompt);
    body.append('scene', JSON.stringify(req.scene));
    const key = import.meta.env.VITE_RENDER_API_KEY;
    const res = await fetch(import.meta.env.VITE_RENDER_API_URL!, {
      method: 'POST',
      body,
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) throw new Error(`Render API returned HTTP ${res.status}`);
    if (res.headers.get('content-type')?.startsWith('image/')) return res.blob();
    const json = (await res.json()) as { imageUrl?: string; imageBase64?: string };
    const url = json.imageBase64 ? `data:image/png;base64,${json.imageBase64}` : json.imageUrl;
    if (!url) throw new Error('Render API response had no image');
    const img = await (await fetch(url)).blob();
    if (!img.type.startsWith('image/')) throw new Error('Render API did not return an image');
    return img;
  },
};
