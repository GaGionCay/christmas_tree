import { describe, expect, it } from 'vitest';
import { stageRules } from './interaction';

const base = { view: 'cards', canEdit: true, mode: 'arrange' as const, selectedId: 'a' };
const off = { selectCard: false, pickGift: false, drag: false, place: false };

describe('stage rules', () => {
  it('selects cards in Edit Cards without moving them until Arrange mode', () => {
    expect(stageRules({ ...base, mode: 'open' })).toEqual({ ...off, selectCard: true });
  });

  it('moves cards in Arrange mode, placing only once a card is selected', () => {
    expect(stageRules(base)).toEqual({ ...off, selectCard: true, drag: true, place: true });
    expect(stageRules({ ...base, selectedId: null })).toEqual({ ...off, selectCard: true, drag: true });
  });

  it('never touches cards in Build Tree, which only picks gift boxes', () => {
    expect(stageRules({ ...base, view: 'build' })).toEqual({ ...off, pickGift: true });
    expect(stageRules({ ...base, view: 'build', mode: 'open' })).toEqual(off);
  });

  it('never edits in other views or on a tree that cannot be edited', () => {
    for (const view of ['explore', 'gallery', 'library']) expect(stageRules({ ...base, view })).toEqual(off);
    expect(stageRules({ ...base, canEdit: false })).toEqual(off);
    expect(stageRules({ ...base, view: 'build', canEdit: false })).toEqual(off);
  });
});
