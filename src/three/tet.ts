/** Tết motifs: the mini lì xì and thẻ lộc hung on the tree, and the lucky coins that replace baubles. */
import * as THREE from 'three';
import type { TetHang } from '../lib/hanging';

export const COIN_TONES = ['#e9b949', '#d9a030'];

/** A coin with a hole, facing +z. */
export const coinGeometry = (radius: number) => new THREE.TorusGeometry(radius * 0.72, radius * 0.3, 6, 18);

/**
 * Glow is kept low: under the bloom pass a bright card loses its outline. `accent` is the colour of the
 * card's type, shown on the seal or the knot so types can still be told apart.
 * With `photo`, the tag is wider and frames it; the returned material takes the picture.
 */
export function tetCard(hang: TetHang, accent: string, photo: boolean) {
  const g = new THREE.Group();
  const paint = (color: string, glow: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, emissive: color, emissiveIntensity: glow, side: THREE.DoubleSide });
  const red = paint('#b50f22', 0.2), gold = paint('#d9a02c', 0.1), type = paint(accent, 0.2);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  let picture: THREE.MeshBasicMaterial | undefined;
  if (hang === 'lixi') {
    box(0.22, 0.32, 0.035, red);
    for (const x of [-0.106, 0.106]) box(0.012, 0.32, 0.045, gold, x);
    box(0.22, 0.014, 0.045, gold, 0, -0.153);
    const flap = new THREE.Shape();
    flap.moveTo(-0.11, 0.16); flap.lineTo(0.11, 0.16); flap.lineTo(0, 0.05);
    add(new THREE.ShapeGeometry(flap), gold, 0, 0, 0.022);
    add(new THREE.CircleGeometry(0.052, 20), gold, 0, -0.045, 0.021);
    add(new THREE.CircleGeometry(0.033, 20), type, 0, -0.045, 0.023);
  } else {
    const w = photo ? 0.34 : 0.19, h = photo ? 0.46 : 0.38, cut = 0.05;
    // a paper tag with clipped shoulders, edged in red
    const outline = (inset: number) => {
      const s = new THREE.Shape();
      const x = w / 2 - inset, y = h / 2 - inset;
      s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y - cut); s.lineTo(x - cut, y); s.lineTo(-x + cut, y); s.lineTo(-x, y - cut);
      return s;
    };
    add(new THREE.ExtrudeGeometry(outline(0), { depth: 0.02, bevelEnabled: false }), red, 0, 0, -0.01);
    add(new THREE.ShapeGeometry(outline(0.022)), gold, 0, 0, 0.012);
    if (photo) {
      picture = new THREE.MeshBasicMaterial({ color: accent });
      add(new THREE.PlaneGeometry(0.27, 0.31), picture, 0, -0.02, 0.015);
    } else {
      // brush strokes of a lucky word
      for (const [y, width] of [[0.055, 0.09], [-0.005, 0.11], [-0.065, 0.075]]) box(width, 0.026, 0.004, red, 0, y, 0.014);
      box(0.024, 0.17, 0.004, red, 0, -0.01, 0.016);
    }
    add(new THREE.TorusGeometry(0.028, 0.01, 8, 16), type, 0, h / 2 + 0.012);
  }
  // tassel
  const bottom = hang === 'lixi' ? -0.16 : photo ? -0.23 : -0.19;
  add(new THREE.SphereGeometry(0.018, 10, 8), gold, 0, bottom - 0.015);
  add(new THREE.ConeGeometry(0.024, 0.09, 10), red, 0, bottom - 0.072);
  return { group: g, picture };
}
