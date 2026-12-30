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

/** The bar of hints lies over the foot of the canvas, this many pixels up. */
export const BAR = 68;
/** The top of the tree's star, and the snow where the front paws of a resting pet are. */
const STAR = new THREE.Vector3(0, 5.36, 0), PAWS = new THREE.Vector3(-1.5, -0.14, 3.15);

/**
 * On a short, upright phone or a near-square window the pets' feet would lie behind that bar. There the picture is drawn a little
 * smaller and slid up, by just enough, with the tree's star left where it was.
 */
export function clearBar(camera: THREE.PerspectiveCamera, width: number, height: number, target: THREE.Vector3, homeY: number, seen = width) {
  camera.zoom = 1;
  camera.clearViewOffset();
  if (seen / height >= 1.1) return camera.updateProjectionMatrix();
  // measured from home, so that turning the view never changes the framing
  const probe = new THREE.PerspectiveCamera(homeFov(seen, height), seen / height, 0.1, 100);
  probe.position.set(0, homeY, homeDistance(seen, height));
  probe.lookAt(target);
  probe.updateMatrixWorld();
  const down = (at: THREE.Vector3) => ((1 - at.clone().project(probe).y) / 2) * height;
  const star = down(STAR), scale = Math.max(0.8, Math.min(1, (height - BAR - star) / (down(PAWS) - star)));
  if (scale < 1) {
    camera.zoom = scale;
    camera.setViewOffset(width, height, 0, (height / 2 - star) * (1 - scale), width, height);
  }
  camera.updateProjectionMatrix();
}

/**
 * Puts the camera home the first time. When the stage changes shape later, it only moves closer or further
 * along the way it is already looking, so resizing the panel never throws away the visitor's angle.
 */
export function refitCamera(camera: THREE.Camera, target: THREE.Vector3, from: number | undefined, to: number, homeY: number) {
  if (from === undefined) camera.position.set(0, homeY, to);
  else if (from !== to) camera.position.sub(target).multiplyScalar(to / from).add(target);
}
