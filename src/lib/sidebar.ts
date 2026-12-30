/** Whether the menu at the side is put away, on screens wide enough to have it there. */
const KEY = 'merryconnect.v1.sidebar';
/** Where the menu is a column of its own rather than a drawer; matches Tailwind's `lg:`. */
export const DESKTOP = '(min-width: 64rem)';
export const isDesktop = () => globalThis.matchMedia?.(DESKTOP).matches ?? innerWidth >= 1024;
export const watchDesktop = (changed: () => void) => {
  const query = globalThis.matchMedia?.(DESKTOP);
  query?.addEventListener('change', changed);
  return () => query?.removeEventListener('change', changed);
};

/** The width of the menu's column, as in its classes. */
export const SIDEBAR = 300;

/**
 * Whether the 3D view may stay at full width while the menu moves, to be resized once rather than at every
 * step. Only where that shows the same picture: a stage wider than it is tall both ways (narrower ones are
 * framed differently), and no zoom, which is measured in shares of the width.
 */
export function canHoldCanvas(stage: Element | null, opening: boolean): boolean {
  if (!stage || stage.querySelector('canvas[data-zoomed]')) return false;
  const { width, height } = stage.getBoundingClientRect();
  return height > 0 && (width - (opening ? SIDEBAR : 0)) / height >= 1.1;
}

export function loadSidebarHidden(): boolean {
  try { return localStorage.getItem(KEY) === 'hidden'; } catch { return false; }
}

export function saveSidebarHidden(hidden: boolean) {
  try { localStorage.setItem(KEY, hidden ? 'hidden' : 'open'); } catch { /* kept for this visit only */ }
}
