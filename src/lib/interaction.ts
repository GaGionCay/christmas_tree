/** What a tap on a Build Tree card or gift box does: open it as a visitor would, or edit it. */
export type BuildMode = 'open' | 'arrange';

/** Which editing gestures the tree accepts; opening, orbiting and zooming work whenever these are off. */
export function stageRules({ view, canEdit, mode, selectedId }: { view: string; canEdit: boolean; mode: BuildMode; selectedId: string | null }) {
  const arrange = view === 'build' && canEdit && mode === 'arrange';
  return {
    /** Tapping a card or box picks it for editing instead of opening it. */
    select: arrange,
    /** A drag that starts on a card moves the card instead of orbiting. */
    drag: arrange,
    /** A tap on the bare tree moves the selected card there. */
    place: arrange && selectedId !== null,
  };
}
