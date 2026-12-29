/**
 * Turning the view. The camera swings about what it looks at, as it always did; zoomed in, it swings about
 * whatever is in the middle of the view instead, which therefore stays exactly where it is on screen. The
 * two differ only in where that centre is, so there are no jumps in going from one to the other.
 */
import * as THREE from 'three';

/** How far up and down the view may be tipped, from straight overhead. */
export const MIN_POLAR = Math.PI * 0.22, MAX_POLAR = Math.PI * 0.54;
/** Each frame spends this much of what is left of a drag, which lets the turn glide to a stop. */
const DAMPING = 0.05;
/** Radians a second when turning by itself. */
const AUTO = ((Math.PI * 2) / 60) * 1.2;
/** What may be turned about lies this close to the trunk. */
const REACH = 4;
/**
 * Half way round something that far out, the view looks twice as far from home. It may stray that far, and
 * this far up or down, but the camera itself stays clear of the branches.
 */
const STRAY = REACH * 2 + 1, RISE = 4, CLEAR = 4;
/** The camera stays this far off the snow. */
const FLOOR = 0.1;

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Turns camera and target together by `yaw` and `pitch` about `centre`. The pitch stops at the limits.
 * With the centre at the target this is a plain orbit.
 */
export function turnAbout(camera: THREE.Vector3, target: THREE.Vector3, centre: THREE.Vector3, yaw: number, pitch: number) {
  const off = camera.clone().sub(target), { phi, theta } = new THREE.Spherical().setFromVector3(off);
  const tip = THREE.MathUtils.clamp(phi + pitch, MIN_POLAR, MAX_POLAR) - phi;
  const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta)), tip));
  off.applyQuaternion(q);
  target.sub(centre).applyQuaternion(q).add(centre);
  camera.copy(target).add(off);
}

/** Moves the pair so the target is within reach of `home`, and the camera clear of the tree and the floor. */
export function keepInBounds(camera: THREE.Vector3, target: THREE.Vector3, home: THREE.Vector3) {
  const off = target.clone().sub(home), flat = Math.hypot(off.x, off.z);
  if (flat > STRAY) { off.x *= STRAY / flat; off.z *= STRAY / flat; }
  off.y = THREE.MathUtils.clamp(off.y, -RISE, RISE);
  const by = off.add(home).sub(target);
  by.y += Math.max(0, FLOOR - (camera.y + by.y));
  const x = camera.x + by.x - home.x, z = camera.z + by.z - home.z, out = Math.hypot(x, z);
  if (out < CLEAR && out > 1e-6) {
    by.x += x * (CLEAR / out - 1);
    by.z += z * (CLEAR / out - 1);
  }
  camera.add(by);
  target.add(by);
}

export function createOrbit(home: THREE.Vector3) {
  let yaw = 0, pitch = 0;
  return {
    /** A drag of so many pixels on a stage this tall: its whole height is once round. */
    drag(dx: number, dy: number, height: number) {
      yaw -= (Math.PI * 2 * dx) / height;
      pitch -= (Math.PI * 2 * dy) / height;
    },
    stop() { yaw = pitch = 0; },
    /** Still turning, from a drag. */
    get moving() { return Math.abs(yaw) > 1e-5 || Math.abs(pitch) > 1e-5; },
    /** One frame. `auto` is the seconds of turning by itself, or 0. */
    step(camera: THREE.Vector3, target: THREE.Vector3, centre: THREE.Vector3 | null, auto = 0) {
      const y = yaw * DAMPING - AUTO * auto, p = pitch * DAMPING;
      yaw *= 1 - DAMPING;
      pitch *= 1 - DAMPING;
      turnAbout(camera, target, centre ?? target.clone(), y, p);
      keepInBounds(camera, target, home);
    },
  };
}

/**
 * The point to turn about: what lies under (px, py), in fractions of the stage, where the visitor zoomed in;
 * failing that what is in the middle; failing that the point of that middle ray nearest the trunk. A thing
 * with `userData.centre` is turned about that, not about the skin of the box that catches its taps.
 */
export function pickCentre(camera: THREE.Camera, things: THREE.Object3D[], px = 0.5, py = 0.5): THREE.Vector3 {
  camera.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  // the village behind is no centre to turn about
  const near = (p: THREE.Vector3) => Math.hypot(p.x, p.z) <= REACH + 0.5 && p.y > -0.2 && p.y < 6;
  for (const [x, y] of [[px, py], [0.5, 0.5]]) {
    ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera);
    const hit = ray.intersectObjects(things, true).find((h) => !(h.object as THREE.Points).isPoints && near(h.point));
    if (!hit) continue;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.centre) return (o.userData.centre as () => THREE.Vector3)();
    return hit.point.clone();
  }
  const { origin: o, direction: d } = ray.ray;
  const at = ray.ray.at(-(o.x * d.x + o.z * d.z) / (d.x * d.x + d.z * d.z), new THREE.Vector3());
  return at.setY(THREE.MathUtils.clamp(at.y, 0, 5.4));
}
