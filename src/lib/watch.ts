/**
 * Watching one pet. The camera circles it at a fixed distance and always looks straight at it, so it stays in
 * the middle from every side; pinching changes only the lens, so the camera never comes any nearer to it.
 */
import * as THREE from 'three';

/** Far enough to stay out of the branches, near enough that the village behind does not loom. */
export const DISTANCE = 7;
/** How much of the view's height the pet fills: to begin with, and the least and most a pinch gives. */
export const FILL = 0.5, FAR_FILL = 0.3, NEAR_FILL = 0.8;
/** From this far down from straight overhead, to begin with and at either end: never under the snow. */
export const PITCH = 1.34, HIGHEST = 0.7, LOWEST = 1.52;

export interface Watching {
  /** Which side it is seen from, and from how high. */
  theta: number;
  phi: number;
  fill: number;
}

/** Where the camera stands to watch `centre`, and its lens, for a pet `tall` units high. */
export function watchPose(centre: THREE.Vector3, tall: number, { theta, phi, fill }: Watching) {
  const position = new THREE.Vector3().setFromSphericalCoords(DISTANCE, phi, theta).add(centre);
  return { position, fov: (2 * Math.atan(tall / (2 * fill * DISTANCE)) * 180) / Math.PI };
}

/** A drag, in pixels of a stage this wide: its width is once round. */
export const turnWatch = (w: Watching, dx: number, dy: number, width: number): Watching => ({
  ...w,
  theta: w.theta - (dx / width) * Math.PI * 2,
  phi: THREE.MathUtils.clamp(w.phi - (dy / width) * Math.PI, HIGHEST, LOWEST),
});

export const pinchWatch = (w: Watching, factor: number): Watching => ({ ...w, fill: THREE.MathUtils.clamp(w.fill * factor, FAR_FILL, NEAR_FILL) });
