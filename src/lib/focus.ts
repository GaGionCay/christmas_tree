/**
 * What the visitor zoomed in on: which pet the pointer means, how the view goes along with it when it
 * walks, and the window that puts it in the middle.
 */
import * as THREE from 'three';
import { lensOf, type View } from './zoom';

/** A pet is meant by a pointer this near its middle, in its own heights, and never less than this in pixels. */
const ROOM = 0.7, LEAST = 48;

export interface Seen {
  id: 'cat' | 'dog';
  /** Its middle and its height as drawn, in pixels. */
  x: number;
  y: number;
  tall: number;
  /** Something stands between it and the camera. */
  hidden: boolean;
}

/** The pet the pointer at (x, y) means, the nearer in its own terms of two; or none. */
export function petUnder(x: number, y: number, pets: Seen[]): Seen | undefined {
  const off = (p: Seen) => Math.hypot(p.x - x, p.y - y) / Math.max(LEAST, p.tall * ROOM);
  return pets.filter((p) => !p.hidden && off(p) <= 1).sort((a, b) => off(a) - off(b))[0];
}

/** Zooming out, the view only starts for home from this close: further in, nothing is dragged away. */
export const HOMEWARD = 1.6;

/** How much of a turned view is left after zooming out from `was` to `next`: 1 all of it, 0 none. */
export const kept = (was: number, next: number) =>
  was <= 1.01 || next >= HOMEWARD ? 1 : Math.min(1, Math.max(0, next - 1) / Math.max(1e-6, Math.min(was, HOMEWARD) - 1));

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Takes camera and target along as the thing watched goes from `from` to `to`: round the trunk with it, so
 * that the tree never comes between, then out or in. It stays on the very same pixel, at the same size.
 */
export function follow(camera: THREE.Vector3, target: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) {
  const turn = Math.atan2(to.x, to.z) - Math.atan2(from.x, from.z);
  const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
  const by = to.clone().sub(from.clone().applyAxisAngle(UP, angle));
  camera.applyAxisAngle(UP, angle).add(by);
  target.applyAxisAngle(UP, angle).add(by);
}

/** The window at magnification `z` with what is now at (px, py), in fractions of the stage, in its middle. */
export function centredOn(view: View, z: number, px: number, py: number): View {
  const lens = lensOf(view), is = Math.max(1, z), room = 1 - 1 / is;
  const place = (at: number) => Math.min(room, Math.max(0, at - 0.5 / is));
  return { z, x: place(view.x + px / lens), y: place(view.y + py / lens) };
}
