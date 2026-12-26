/**
 * Length and position of a voice note. MediaRecorder writes WebM/Opus without a length in the
 * header, so <audio> reports Infinity (or NaN before metadata) until it has read to the end.
 */

/** A usable length in seconds, or undefined. */
export const validDuration = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;

/** The element's length when it knows it, else the one measured while recording; 0 when unknown. */
export const resolveDuration = (elementSec: number, fallbackSec?: number): number =>
  validDuration(elementSec) ?? validDuration(fallbackSec) ?? 0;

/** Keeps a position inside the note. With an unknown length only the lower bound applies. */
export function clampTime(time: number, duration: number): number {
  if (!Number.isFinite(time) || time < 0) return 0;
  return duration > 0 ? Math.min(time, duration) : time;
}
