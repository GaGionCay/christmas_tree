/** The openable boxes under the 3D tree. Each archetype shapes its own; a child named `lid` is what lifts. */
import * as THREE from 'three';

/** Colours chosen for the box in a slot. */
export type GiftPaint = ({ color?: string; ribbon?: string } | undefined)[];

type Lit = THREE.Material & { color: THREE.Color; emissiveIntensity?: number };

/** A lì xì standing upright: a red envelope whose pointed flap, named `lid`, swings up on its top edge. */
function envelope(size: number, paint: GiftPaint[number]) {
  const w = size * 0.95, h = size * 1.4, d = size * 0.14;
  const item = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: paint?.color ?? '#c8102e', roughness: 0.55 });
  const tie = paint?.ribbon ?? '#e9b949';
  const gold = new THREE.MeshStandardMaterial({ color: tie, roughness: 0.35, metalness: 0.5, emissive: tie, emissiveIntensity: 0.2, side: THREE.DoubleSide });
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(0, y, z);
    parent.add(mesh);
    return mesh;
  };
  add(item, new THREE.BoxGeometry(w, h, d), red, h / 2);
  add(item, new THREE.BoxGeometry(w * 1.03, h * 0.04, d * 1.05), gold, h * 0.08);
  add(item, new THREE.CircleGeometry(w * 0.2, 24), gold, h * 0.42, d / 2 + 0.004);
  const flap = new THREE.Group();
  flap.name = 'lid';
  flap.position.set(0, h, d / 2 + 0.008);
  const point = new THREE.Shape();
  point.moveTo(-w / 2, 0);
  point.lineTo(w / 2, 0);
  point.lineTo(0, -h * 0.34);
  add(flap, new THREE.ShapeGeometry(point), gold, 0);
  item.add(flap);
  item.userData.hinge = true;
  return item;
}

/** With `envelopes` (their chosen colours), every box is a lì xì instead. */
export function createGiftSet(envelopes?: GiftPaint, slots?: readonly number[]) {
  const group = new THREE.Group();
  const boxes: { slot: number; item: THREE.Object3D; lid: THREE.Object3D; lidY: number; size: number; lift: number; mats: { m: Lit; color: THREE.Color; emissive?: number }[] }[] = [];
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const add = (slot: number, box: THREE.Object3D, size: number) => {
    if (slots) {
      if (!slots.includes(slot)) return; // nothing stands there
      // a few stand closer in: clear of the bar along the bottom of the screen and of the sleepers on each side
      const wide = Math.hypot(box.position.x, box.position.z) > 1.6;
      box.position.x *= wide ? 0.75 : 1;
      box.position.z *= wide ? 0.75 : 0.8;
    }
    let item = box;
    if (envelopes) {
      // stands where the box would, facing out and leaning back a little
      item = envelope(size, envelopes[slot]);
      item.position.copy(box.position);
      item.rotation.set(-0.12, Math.atan2(box.position.x, box.position.z) * 0.5, 0, 'YXZ');
    }
    // own materials: the body of the tree may share them, and is lit differently
    const own = new Map<THREE.Material, Lit>();
    item.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const from = mesh.material as Lit;
      if (!own.has(from)) own.set(from, from.clone() as Lit);
      mesh.material = own.get(from)!;
    });
    const lid = item.getObjectByName('lid') ?? item;
    // a bigger invisible target for fingers
    const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(size * 0.8, coarse ? 0.32 : 0.24), 8, 6), hitMat);
    hit.position.y = size * 0.5;
    item.add(hit);
    item.userData.giftSlot = slot;
    group.add(item);
    boxes.push({ slot, item, lid, lidY: lid.position.y, size, lift: -1, mats: [...own.values()].map((m) => ({ m, color: m.color.clone(), emissive: m.emissiveIntensity })) });
  };

  /**
   * A box that has not been opened stays shut, with its lid at rest; only an opened one lifts its lid, and
   * stays ajar. `still` is for reduced motion.
   */
  const update = (opened: readonly number[], dim: boolean, still: boolean) => {
    for (const b of boxes) {
      const open = opened.includes(b.slot);
      const goal = open ? 1 : 0;
      // the first frame shows the saved state, without replaying the opening
      b.lift = still || b.lift < 0 ? goal : b.lift + (goal - b.lift) * 0.08;
      if (b.item.userData.hinge) b.lid.rotation.x = -b.lift * 2.4;
      else {
        b.lid.position.y = b.lidY + b.size * b.lift * 0.45;
        b.lid.rotation.z = b.lift * 0.45;
      }
      const k = dim && open ? 0.42 : 1;
      for (const { m, color, emissive } of b.mats) {
        m.color.copy(color).multiplyScalar(k);
        if (emissive !== undefined) m.emissiveIntensity = emissive * k;
      }
    }
  };

  return { group, add, update };
}
