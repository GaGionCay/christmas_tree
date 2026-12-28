/** The width of the Build Tree / Edit Cards panel on screens wide enough to have it at the side. */
export const PANEL = { min: 320, share: 0.45, start: 380, step: 24 };
const KEY = 'merryconnect.v1.panelWidth';
const OPEN_KEY = 'merryconnect.v1.panel';
/** How long the panel and the stage take to move; matches `duration-300` in their classes. */
export const PANEL_MS = 300;

/** Which panel sits beside the tree, and whether it is put away. */
export interface PanelState { view: 'build' | 'cards'; collapsed: boolean }

/** Read before the first paint, so a reload shows the panel as it was. Like the open tab, it lasts for the session. */
export function loadPanelState(): PanelState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(OPEN_KEY) ?? 'null') as Partial<PanelState> | null;
    return saved?.view === 'build' || saved?.view === 'cards' ? { view: saved.view, collapsed: saved.collapsed === true } : null;
  } catch { return null; }
}

export function savePanelState(state: PanelState | null) {
  try {
    if (state) sessionStorage.setItem(OPEN_KEY, JSON.stringify(state));
    else sessionStorage.removeItem(OPEN_KEY);
  } catch { /* a reload just starts without the panel */ }
}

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
