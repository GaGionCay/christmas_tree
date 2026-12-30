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

export function loadSidebarHidden(): boolean {
  try { return localStorage.getItem(KEY) === 'hidden'; } catch { return false; }
}

export function saveSidebarHidden(hidden: boolean) {
  try { localStorage.setItem(KEY, hidden ? 'hidden' : 'open'); } catch { /* kept for this visit only */ }
}
