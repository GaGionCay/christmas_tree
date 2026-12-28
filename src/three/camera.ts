import * as THREE from 'three';

const FOV = 36;
/**
 * The lens's vertical angle. An upright phone would crop away most of the town at the sides, so from 4:5
 * narrowing to 1:2 the lens widens, and the camera steps in to keep the tree the same size.
 */
export const homeFov = (width: number, height: number) => FOV + 10 * Math.min(1, Math.max(0, (0.8 - width / height) / 0.3));
const half = (fov: number) => Math.tan((fov * Math.PI) / 360);

/** How far the camera stands for the whole tree to fit a stage of this size. */
export const homeDistance = (width: number, height: number) =>
  Math.min(19, Math.max(11.2, 7.6 / (width / height)) * (half(FOV) / half(homeFov(width, height))));

/**
 * Puts the camera home the first time. When the stage changes shape later, it only moves closer or further
 * along the way it is already looking, so resizing the panel never throws away the visitor's angle.
 */
export function refitCamera(camera: THREE.Camera, target: THREE.Vector3, from: number | undefined, to: number, homeY: number) {
  if (from === undefined) camera.position.set(0, homeY, to);
  else if (from !== to) camera.position.sub(target).multiplyScalar(to / from).add(target);
}
