import * as THREE from 'three';

/** How far the camera stands for the whole tree to fit a stage of this size. */
export const homeDistance = (width: number, height: number) => Math.min(19, Math.max(11.2, 7.6 / (width / height)));

/**
 * Puts the camera home the first time. When the stage changes shape later, it only moves closer or further
 * along the way it is already looking, so resizing the panel never throws away the visitor's angle.
 */
export function refitCamera(camera: THREE.Camera, target: THREE.Vector3, from: number | undefined, to: number, homeY: number) {
  if (from === undefined) camera.position.set(0, homeY, to);
  else if (from !== to) camera.position.sub(target).multiplyScalar(to / from).add(target);
}
