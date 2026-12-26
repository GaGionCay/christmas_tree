import daNang from '../data/LH.jpg';

/**
 * Photos shipped with the app. Trees store the stable key, not the built URL (which changes
 * between builds), so they survive reloads, share links and JSON export.
 */
export const BUNDLED_PHOTOS: Record<string, string> = { 'bundled:da-nang': daNang };

export const photoSrc = (image: string) => BUNDLED_PHOTOS[image] ?? image;
