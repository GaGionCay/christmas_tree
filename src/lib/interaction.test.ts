import { describe, expect, it } from 'vitest';
import { stageRules } from './interaction';

const base = { view: 'build', canEdit: true, mode: 'arrange' as const, selectedId: 'a' };
const off = { select: false, drag: false, place: false };

describe('stage rules', () => {
  it('leaves taps and drags to opening and orbiting while Build Tree is in Open mode', () => {
    expect(stageRules({ ...base, mode: 'open' })).toEqual(off);
  });

  it('edits in Arrange mode, placing only once a card is selected', () => {
    expect(stageRules(base)).toEqual({ select: true, drag: true, place: true });
    expect(stageRules({ ...base, selectedId: null })).toEqual({ select: true, drag: true, place: false });
  });

  it('never edits outside Build Tree or on a tree that cannot be edited', () => {
    for (const view of ['explore', 'gallery', 'library']) expect(stageRules({ ...base, view })).toEqual(off);
    expect(stageRules({ ...base, canEdit: false })).toEqual(off);
  });
});
