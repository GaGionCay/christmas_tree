// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MAX_POLAR, MIN_POLAR, createOrbit, keepInBounds, pickCentre, turnAbout } from './orbit';
import { HOME_VIEW, applyView, limitsAt, zoomAt } from './zoom';
import { throwFrom } from '../three/toys';
import { buildCat } from '../three/cat';

const HOME = new THREE.Vector3(0, 2.65, 0);
const start = () => ({ camera: new THREE.Vector3(0, 3.7, 11.2), target: HOME.clone() });
const polar = (camera: THREE.Vector3, target: THREE.Vector3) => new THREE.Spherical().setFromVector3(camera.clone().sub(target)).phi;

/** Where a world point is on a stage zoomed like this. */
function seen(camera: THREE.Vector3, target: THREE.Vector3, at: THREE.Vector3) {
  const lens = new THREE.PerspectiveCamera(36, 1100 / 830, 0.1, 100);
  lens.position.copy(camera);
  lens.lookAt(target);
  lens.updateMatrixWorld();
  applyView(lens, 1100, 830, { zoom: 1, offsetY: 0 }, zoomAt(HOME_VIEW, 2.4, 0.8, 0.7, limitsAt(11.25)));
  return at.clone().project(lens);
}

describe('turning the view', () => {
  it('goes all the way round and on, sideways', () => {
    const { camera, target } = start(), angles: number[] = [];
    for (let i = 0; i < 16; i++) {
      turnAbout(camera, target, target.clone(), Math.PI / 4, 0);
      angles.push(Math.atan2(camera.x, camera.z));
    }
    // twice round, back where it began, the same distance away
    expect(angles[7]).toBeCloseTo(0);
    // half way, straight behind
    expect(Math.cos(angles[3])).toBeCloseTo(-1);
    expect(camera.distanceTo(new THREE.Vector3(0, 3.7, 11.2))).toBeCloseTo(0);
  });

  it('keeps the centre it turns about exactly where it was on screen, however zoomed', () => {
    const { camera, target } = start(), centre = new THREE.Vector3(1.9, 0.5, 2.1);
    const was = seen(camera, target, centre);
    for (let i = 0; i < 24; i++) {
      turnAbout(camera, target, centre, 0.4, i < 12 ? 0.06 : -0.09);
      const now = seen(camera, target, centre);
      expect(now.x).toBeCloseTo(was.x, 5);
      expect(now.y).toBeCloseTo(was.y, 5);
    }
  });

  it('stops tipping at the old limits, about any centre', () => {
    for (const [pitch, limit] of [[9, MAX_POLAR], [-9, MIN_POLAR]]) {
      const { camera, target } = start();
      turnAbout(camera, target, new THREE.Vector3(1, 1, 2), 0.3, pitch);
      expect(polar(camera, target)).toBeCloseTo(limit);
    }
  });

  it('never goes under the floor or strays from the tree', () => {
    const camera = new THREE.Vector3(0, -2, 11), target = new THREE.Vector3(9, -3, 0);
    keepInBounds(camera, target, HOME);
    expect(camera.y).toBeGreaterThanOrEqual(0.1);
    expect(Math.hypot(target.x, target.z)).toBeLessThanOrEqual(9.0001);
    const close = new THREE.Vector3(1, 3, 1);
    keepInBounds(close, HOME.clone(), HOME);
    expect(Math.hypot(close.x, close.z)).toBeCloseTo(4);
  });

  it('turns all the way about a pet out at the side without the bounds ever pulling it off', () => {
    const { camera, target } = start(), pet = new THREE.Vector3(3.6, 0.5, 1.5), orbit = createOrbit(HOME);
    const was = seen(camera, target, pet);
    orbit.drag(-1600, 0, 800);
    for (let i = 0; i < 500; i++) {
      orbit.step(camera, target, pet);
      const now = seen(camera, target, pet);
      expect(now.x).toBeCloseTo(was.x, 4);
      expect(Math.hypot(camera.x, camera.z)).toBeGreaterThan(4);
    }
  });

  it('turns by a drag as far as it did, gliding to a stop', () => {
    const { camera, target } = start(), orbit = createOrbit(HOME);
    orbit.drag(-200, 0, 800);
    for (let i = 0; i < 400; i++) orbit.step(camera, target, null);
    expect(Math.atan2(camera.x, camera.z)).toBeCloseTo(Math.PI / 2, 2);
    expect(orbit.moving).toBe(false);
  });

  it('turns about what was zoomed toward, or the middle, or else near the trunk', () => {
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 3, 11);
    camera.lookAt(0, 3, 0);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial());
    ball.position.set(0, 3, 2);
    ball.updateMatrixWorld();
    expect(pickCentre(camera, [ball]).z).toBeCloseTo(2.5, 1);
    expect(pickCentre(camera, []).length()).toBeCloseTo(3, 1);
    // off to one side, a second ball under the pointer wins over the one in the middle
    const other = ball.clone();
    other.position.set(1.5, 3, 2);
    other.updateMatrixWorld();
    const at = other.position.clone().project(camera);
    expect(pickCentre(camera, [ball, other], (at.x + 1) / 2, (1 - at.y) / 2).x).toBeCloseTo(1.5, 0);
    // and empty sky under the pointer falls back to the middle
    expect(pickCentre(camera, [ball], 0.02, 0.02).z).toBeCloseTo(2.5, 1);
  });

  it('turns about a whole pet, not the skin of the box round it', () => {
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 3, 11);
    camera.lookAt(0, 3, 0);
    const pet = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    box.position.set(0, 3, 1);
    pet.add(box);
    pet.updateMatrixWorld();
    pet.userData.centre = () => new THREE.Vector3(0, 3, 1);
    expect(pickCentre(camera, [pet]).z).toBe(1);
  });
});

describe('a toy thrown after turning round', () => {
  it('never comes in through the tree', () => {
    const land = new THREE.Vector3(1.8, 0, 2.2), out = new THREE.Vector3();
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      throwFrom(new THREE.Vector3(Math.sin(a) * 11, 3.7, Math.cos(a) * 11), land, out);
      expect(Math.hypot(out.x, out.z)).toBeGreaterThanOrEqual(Math.hypot(land.x, land.z) - 1e-6);
      expect(out.distanceTo(land)).toBeCloseTo(2);
    }
  });
});

describe('taps near a pet', () => {
  it('are not caught by its whiskers from far off', () => {
    const cat = buildCat();
    cat.group.updateMatrixWorld(true);
    // a ray passing well above the cat, which a line's wide margin used to catch
    const ray = new THREE.Raycaster(new THREE.Vector3(cat.group.position.x, 1.7, 5), new THREE.Vector3(0, 0, -1));
    ray.camera = new THREE.PerspectiveCamera();
    expect(ray.intersectObject(cat.group, true)).toHaveLength(0);
  });
});
