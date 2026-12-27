/** What a tap on an editing panel's tree does: act as for a visitor, or edit what was tapped. */
export type StageMode = 'open' | 'arrange';

/** Which editing gestures the tree accepts; opening, orbiting and zooming work whenever these are off. */
export function stageRules({ view, canEdit, mode, selectedId }: { view: string; canEdit: boolean; mode: StageMode; selectedId: string | null }) {
  const cards = view === 'cards' && canEdit;
  const arrange = mode === 'arrange';
  return {
    /** Tapping a card picks it in Edit Cards instead of opening it. */
    selectCard: cards,
    /** Tapping a gift box picks it for editing in Build Tree instead of opening it. */
    pickGift: view === 'build' && canEdit && arrange,
    /** A drag that starts on a card moves the card instead of orbiting. */
    drag: cards && arrange,
    /** A tap on the bare tree moves the selected card there. */
    place: cards && arrange && selectedId !== null,
  };
}
