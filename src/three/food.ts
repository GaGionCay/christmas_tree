/** The pets' bowls and the kibble in them. A bowl stands where its pet's mouth comes down. */
import * as THREE from 'three';
import { PILE, type Feeder } from '../lib/feeding';
import type { PetId } from '../data/food';
import { snowHeight } from './petKit';

/** How far in front of a resting pet's middle its mouth reaches, at full size; measured from the models. */
export const REACH: Record<PetId, number> = { cat: 0.873, dog: 0.968 };
/**
 * The way each turns to eat: always side on, so the bowl lies beside it rather than in front, where the bar
 * along the bottom of the screen would hide it. A wide screen has room outwards; on a narrower one that is
 * off the screen, so they turn towards each other.
 */
export const eatFace = (pet: PetId, wide: boolean) => (pet === 'cat' ? 1.7 : -1.7) * (wide ? 1 : -1);
export const BOWL_RADIUS = 0.175;

/** Where the bowl of a pet resting `r` out at `home` stands. */
export function bowlSpot(pet: PetId, home: number, r: number, size: number, face: number, out: THREE.Vector3) {
  const x = Math.sin(home) * r + Math.sin(face) * REACH[pet] * size;
  const z = Math.cos(home) * r + Math.cos(face) * REACH[pet] * size;
  return out.set(x, snowHeight(Math.hypot(x, z)), z);
}

const PIECE_COLOR = ['#8a5328', '#9c6230', '#77451f'];

function bowl() {
  const group = new THREE.Group();
  // up the outside, over the rim, down to the floor inside
  const profile = [[0, 0], [0.135, 0], [0.165, 0.02], [BOWL_RADIUS, 0.058], [0.162, 0.066], [0.145, 0.052], [0.12, 0.024], [0, 0.02]].map(([x, y]) => new THREE.Vector2(x, y));
  const china = new THREE.MeshStandardMaterial({ color: '#f2ece0', roughness: 0.35, side: THREE.DoubleSide, transparent: true });
  // the colour of the brand, round its side
  const band = new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.5, transparent: true });
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 32), china));
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(BOWL_RADIUS + 0.002, 0.168, 0.03, 32, 1, true), band).translateY(0.038));
  const kibble = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.026, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true, transparent: true }), PILE.length);
  const at = new THREE.Object3D(), color = new THREE.Color();
  PILE.forEach((p, i) => {
    at.position.set(p.x, p.y, p.z);
    at.rotation.set(i * 1.3, i * 2.1, i * 0.7);
    at.scale.set(1, 0.65, 1);
    at.updateMatrix();
    kibble.setMatrixAt(i, at.matrix);
    kibble.setColorAt(i, color.set(PIECE_COLOR[i % 3]));
  });
  kibble.name = 'kibble';
  group.add(kibble);
  group.visible = false;
  // nothing here is there to be tapped
  group.traverse((o) => { o.raycast = () => {}; });
  return { group, kibble, band, materials: [china, band, kibble.material as THREE.Material] };
}

export function buildBowls() {
  const group = new THREE.Group();
  const bowls = { cat: bowl(), dog: bowl() };
  bowls.cat.group.name = 'cat-bowl';
  bowls.dog.group.name = 'dog-bowl';
  group.add(bowls.cat.group, bowls.dog.group);

  /** `home` and `r` say where the pet rests; `feeder` is missing when the pet is put away. */
  const update = (pet: PetId, feeder: Feeder | undefined, home: number, r: number, size: number, wide: boolean) => {
    const { group: dish, kibble, band, materials } = bowls[pet];
    const meal = feeder?.bowl;
    dish.visible = !!meal;
    if (!meal) return;
    const face = eatFace(pet, wide);
    bowlSpot(pet, home, r, size, face, dish.position);
    // its far side leads away from the pet, as the pile is laid out
    dish.rotation.y = face;
    dish.scale.setScalar(size);
    kibble.count = meal.left;
    band.color.set(meal.food.color);
    for (const m of materials) m.opacity = feeder.opacity;
  };

  // Unseen, both are drawn for a frame or two, so that the graphics card makes their shaders while the page is
  // loading and not, with a jolt, as the first bowl is put down.
  let cold = 2;
  const warm = () => { cold = 2; };
  /** After `update`, each frame. */
  const warmUp = () => {
    if (!cold) return;
    cold--;
    for (const { group: dish } of Object.values(bowls)) {
      if (dish.visible) continue;
      dish.visible = true;
      dish.position.set(0, 0, 0);
      dish.scale.setScalar(1e-4);
    }
  };

  return { group, update, warm, warmUp };
}
