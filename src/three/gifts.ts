/** The openable boxes under the 3D tree. Each archetype shapes its own; a child named `lid` is what lifts. */
import * as THREE from 'three';

/** Colours chosen for the box in a slot. */
export type GiftPaint = ({ color?: string; ribbon?: string } | undefined)[];

type Lit = THREE.Material & { color: THREE.Color; emissiveIntensity?: number };

export function createGiftSet() {
  const group = new THREE.Group();
  const boxes: { slot: number; item: THREE.Object3D; lid: THREE.Object3D; lidY: number; size: number; lift: number; mats: { m: Lit; color: THREE.Color; emissive?: number }[] }[] = [];
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const add = (slot: number, item: THREE.Object3D, size: number) => {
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

  /** Closed boxes wobble their lids; opened ones stay ajar. `still` is for reduced motion. */
  const update = (time: number, opened: readonly number[], dim: boolean, still: boolean) => {
    for (const b of boxes) {
      const open = opened.includes(b.slot);
      const goal = open ? 1 : 0;
      // the first frame shows the saved state, without replaying the opening
      b.lift = still || b.lift < 0 ? goal : b.lift + (goal - b.lift) * 0.08;
      const hop = open || still ? 0 : Math.max(0, Math.sin(time * 2.4 + b.slot * 1.7)) ** 6;
      b.lid.position.y = b.lidY + b.size * (b.lift * 0.45 + hop * 0.14);
      b.lid.rotation.z = b.lift * 0.45 + hop * Math.sin(time * 18) * 0.08;
      const k = dim && open ? 0.42 : 1;
      for (const { m, color, emissive } of b.mats) {
        m.color.copy(color).multiplyScalar(k);
        if (emissive !== undefined) m.emissiveIntensity = emissive * k;
      }
    }
  };

  return { group, add, update };
}
