import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FAR_FILL, FILL, HIGHEST, LOWEST, NEAR_FILL, PITCH, pinchWatch, turnWatch, watchPose, type Watching } from './watch';
import { cut, cutShader, letThrough } from '../three/seeThrough';

const centre = new THREE.Vector3(2.4, 0.35, 1.6), TALL = 0.9;
const start: Watching = { theta: 0.3, phi: PITCH, fill: FILL };

/** Where the middle and the two ends of the pet are drawn, -1 to 1. */
function drawn(watching: Watching, width: number, height: number) {
  const { position, fov } = watchPose(centre, TALL, watching);
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  camera.position.copy(position);
  camera.lookAt(centre);
  camera.updateMatrixWorld();
  const at = (y: number) => centre.clone().setY(centre.y + y).project(camera);
  return { middle: at(0), top: at(TALL / 2), foot: at(-TALL / 2), position };
}

describe('watching a pet', () => {
  for (const [name, width, height] of [['a 390x844 phone', 390, 720], ['a 375x667 phone', 375, 545]] as const) {
    it(`keeps it in the middle and half the height from every side on ${name}`, () => {
      let watching = start;
      for (let i = 0; i <= 8; i++) {
        const seen = drawn(watching, width, height);
        expect(seen.middle.x).toBeCloseTo(0, 5);
        expect(seen.middle.y).toBeCloseTo(0, 5);
        // half of the view's two units, give or take the slant it is seen at
        expect(seen.top.y - seen.foot.y).toBeGreaterThan(0.9);
        expect(seen.top.y - seen.foot.y).toBeLessThan(1.1);
        watching = turnWatch(watching, width / 8, 0, width);
      }
      // the width of the stage was once round
      expect(watching.theta).toBeCloseTo(start.theta - Math.PI * 2 * (9 / 8), 5);
    });
  }

  it('never takes the camera under the snow, or over the top', () => {
    expect(turnWatch(start, 0, -9999, 390).phi).toBe(LOWEST);
    expect(turnWatch(start, 0, 9999, 390).phi).toBe(HIGHEST);
    expect(drawn({ ...start, phi: LOWEST }, 390, 720).position.y).toBeGreaterThan(0.3);
  });

  it('pinches toward the pet, within limits, without moving the camera', () => {
    expect(pinchWatch(start, 99).fill).toBe(NEAR_FILL);
    expect(pinchWatch(start, 0.01).fill).toBe(FAR_FILL);
    const near = drawn(pinchWatch(start, 1.4), 390, 720);
    expect(near.position.distanceTo(drawn(start, 390, 720).position)).toBeCloseTo(0);
    expect(near.middle.x).toBeCloseTo(0, 5);
  });
});

describe('the window through whatever is in the way', () => {
  it('cuts only what is nearer than the pet and off the ground', () => {
    const shader = { vertexShader: 'void main() {\n#include <project_vertex>\n}', fragmentShader: 'void main() {\n}', uniforms: {} as Record<string, unknown> };
    cutShader(shader);
    expect(shader.fragmentShader).toMatch(/vCutClip\.z < uCutNear && vCutY > /);
    expect(shader.fragmentShader).toContain('discard');
    expect(shader.uniforms.uCut).toBe(cut.uCut);
  });

  it('readies the tree and leaves the pets be', () => {
    const tree = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const pet = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const scene = new THREE.Group().add(tree, pet);
    const plain = tree.material.customProgramCacheKey();
    letThrough(scene, new Set([pet]));
    letThrough(scene, new Set([pet]));
    expect(tree.material.customProgramCacheKey()).toBe(`${plain}|cut`);
    expect(pet.material.customProgramCacheKey()).toBe(plain);
  });
});
