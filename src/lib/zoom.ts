/**
 * The visitor's zoom, as a window over the picture the camera takes from home. Closer than home is done by
 * the lens, not by walking the camera in: whatever is under the pointer then stays exactly under it, near or
 * far, and the camera never ends up inside the tree. Further out than home the camera steps back.
 */
import type * as THREE from 'three';

export interface View {
  /** Magnification: 1 is the framing the page opens with. */
  z: number;
  /** The window's top left corner, as fractions of the whole picture: a new stage size keeps its place. */
  x: number;
  y: number;
}
export interface Limits { min: number; max: number }

export const HOME_VIEW: View = { z: 1, x: 0, y: 0 };
/** How far the camera may step back, as it always could. */
export const FURTHEST = 20;
/** The most the lens magnifies: enough for a pet on a phone to fill half the screen. */
export const CLOSEST = 5.5;
export const limitsAt = (homeLength: number): Limits => ({ min: homeLength / FURTHEST, max: CLOSEST });

/** How much of the zoom the lens does; below 1 the camera does the rest by stepping back. */
export const lensOf = (view: View) => Math.max(1, view.z);
export const backOf = (view: View) => 1 / Math.min(1, view.z);
/** Zoomed in far enough that dragging moves the picture rather than turning the tree. */
export const zoomedIn = (view: View) => view.z > 1.01;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The window never leaves the picture, so the scene cannot be lost; at home size there is nowhere to go. */
export function clampView({ z, x, y }: View, { min, max }: Limits): View {
  const zoom = clamp(z, min, max), room = 1 - 1 / Math.max(1, zoom);
  return { z: zoom, x: clamp(x, 0, room), y: clamp(y, 0, room) };
}

/** Zooms so that what is at (px, py), in fractions of the stage, stays there. */
export function zoomAt(view: View, z: number, px: number, py: number, limits: Limits): View {
  const zoom = clamp(z, limits.min, limits.max), was = lensOf(view), is = Math.max(1, zoom);
  return clampView({ z: zoom, x: view.x + px / was - px / is, y: view.y + py / was - py / is }, limits);
}

/** Drags the picture by (dx, dy), in fractions of the stage. */
export const panBy = (view: View, dx: number, dy: number, limits: Limits) =>
  clampView({ z: view.z, x: view.x - dx / lensOf(view), y: view.y - dy / lensOf(view) }, limits);

/** What the stage's own framing asks of the lens, before the visitor's zoom: see `clearBar`. */
export interface Framing { zoom: number; offsetY: number }

export function applyView(camera: THREE.PerspectiveCamera, width: number, height: number, framing: Framing, view: View) {
  const lens = lensOf(view);
  camera.zoom = framing.zoom;
  if (lens === 1 && !framing.offsetY) camera.clearViewOffset();
  else camera.setViewOffset(width, height, view.x * width, view.y * height + framing.offsetY, width / lens, height / lens);
  camera.updateProjectionMatrix();
}
