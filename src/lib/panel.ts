/** The width of the Build Tree / Edit Cards panel on screens wide enough to have it at the side. */
export const PANEL = { min: 320, share: 0.45, start: 380, step: 24 };
const KEY = 'merryconnect.v1.panelWidth';

/** At most 45% of the window, except that the minimum wins where the two cross. */
export const maxPanel = (viewport: number) => Math.round(Math.max(PANEL.min, viewport * PANEL.share));
export const clampPanel = (width: number, viewport: number) => Math.round(Math.min(maxPanel(viewport), Math.max(PANEL.min, width)));

export function loadPanelWidth(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : PANEL.start;
  } catch { return PANEL.start; }
}

export function savePanelWidth(width: number) {
  try { localStorage.setItem(KEY, String(width)); } catch { /* kept for this visit only */ }
}
