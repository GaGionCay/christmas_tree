import { describe, expect, it } from 'vitest';
import { seedTree } from '../data/seed';
import { removeType, saveType, typeOf } from './cardTypes';
import { foliageShades, hexToHsl, hslToHex, isHex, lightColors, ornamentColors, withHue } from './colors';
import { decodeTree, encodeTree, mergeTrees, sanitizeTree } from './share';
import { audioType, formatClock, micError, pickRecorderType, recordingBlocker } from './voice';

const secret = { id: 't-secret', name: 'Bí mật', icon: '🤫', color: '#123456' };

describe('removing vouchers', () => {
  const old = {
    version: 2,
    quota: { limit: 3, period: 'week', override: false },
    cards: [{ id: 'v', category: 'voucher', shape: 'gift', title: 'Hotpot', message: 'm', audio: 'data:audio/webm;base64,AAAA' }],
  };
  it('turns a saved voucher card into a wish without losing anything, and drops the quota', () => {
    const tree = sanitizeTree(old);
    expect(tree.cards[0]).toMatchObject({ category: 'wish', shape: 'gift', title: 'Hotpot', message: 'm', audio: old.cards[0].audio });
    expect(tree).not.toHaveProperty('quota');
  });
  it('cannot be brought back as a custom type', () => {
    const tree = sanitizeTree({ ...old, cardTypes: [{ ...secret, id: 'voucher' }] });
    expect([tree.cardTypes, tree.cards[0].category]).toEqual([[], 'wish']);
  });
});

describe('custom card types', () => {
  const withType = () => {
    const tree = saveType(seedTree('vi'), secret);
    tree.cards[0] = { ...tree.cards[0], category: secret.id };
    return tree;
  };
  it('survives JSON export and share links', async () => {
    const tree = withType();
    for (const back of [sanitizeTree(JSON.parse(JSON.stringify(tree))), await decodeTree((await encodeTree(tree)).data)]) {
      expect([back.cardTypes, back.cards[0].category]).toEqual([[secret], secret.id]);
    }
  });
  it('is edited in place, and its cards become wishes when it is deleted', () => {
    const renamed = saveType(withType(), { ...secret, name: 'Lời yêu' });
    expect(renamed.cardTypes).toHaveLength(1);
    expect(typeOf(renamed, secret.id, 'vi').name).toBe('Lời yêu');
    const gone = removeType(renamed, secret.id);
    expect([gone.cardTypes, gone.cards[0].category, gone.cards.length]).toEqual([[], 'wish', 9]);
  });
  it('cleans untrusted types and follows merged cards', () => {
    const tree = sanitizeTree({ cards: [{ category: 't-nope' }], cardTypes: [{ id: 'a', name: ' ' }, { id: 'memory', name: 'x' }, { id: 'b', name: 'B', color: 'red;}' }] });
    expect(tree.cardTypes).toEqual([{ id: 'b', name: 'B', icon: '🏷️', color: '#e5395a' }]);
    expect(tree.cards[0].category).toBe('wish');
    expect(mergeTrees(seedTree('vi'), withType()).cardTypes).toEqual([secret]);
  });
});

describe('colours', () => {
  it('persists valid hex colours only', async () => {
    const tree = { ...seedTree('en'), topper: 'bell' as const, colors: { foliage: '#112233', lights: '#FF0000', ornaments: 'url(x)' } };
    const back = await decodeTree((await encodeTree(tree)).data);
    expect([back.colors, back.topper]).toEqual([{ foliage: '#112233', lights: '#ff0000' }, 'bell']);
    expect(sanitizeTree({ cards: [] }).colors).toBeUndefined();
  });
  it('derives shades from one colour and falls back to presets', () => {
    const tree = seedTree('en');
    expect(lightColors(tree)).toEqual(['#ffc56b', '#ffdd9e']);
    expect(lightColors({ ...tree, colors: { lights: '#00ff00' } })[0]).toBe('#00ff00');
    expect(ornamentColors({ ...tree, colors: { ornaments: '#c8102e' } }).every(isHex)).toBe(true);
    expect(foliageShades('frosted', '#335577')).toHaveLength(4);
    expect(hslToHex(...hexToHsl('#c8102e'))).toBe('#c8102e');
    expect(Math.round(hexToHsl(withHue('#ffffff', 200))[0])).toBe(200);
  });
});

describe('voice note helpers', () => {
  it('prefers the most widely playable format the recorder supports', () => {
    expect(pickRecorderType(() => true)).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(pickRecorderType((x) => x.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickRecorderType((x) => x.startsWith('audio/ogg'))).toBe('audio/ogg;codecs=opus');
    expect(pickRecorderType(() => false)).toBeUndefined();
  });
  it('stores a plain audio type', () => {
    expect(audioType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(audioType('video/mp4')).toBe('audio/mp4');
    expect(audioType('', 'memo.m4a')).toBe('audio/mp4');
    expect(audioType('image/png', 'x.mp3')).toBeNull();
  });
  it('explains why recording failed', () => {
    expect(recordingBlocker({ secure: false, getUserMedia: false, recorder: true })).toBe('insecure');
    expect(recordingBlocker({ secure: true, getUserMedia: true, recorder: false })).toBe('unsupported');
    expect(recordingBlocker({ secure: true, getUserMedia: true, recorder: true })).toBeNull();
    expect([micError({ name: 'NotAllowedError' }), micError({ name: 'NotFoundError' }), micError(null)]).toEqual(['denied', 'no-mic', 'failed']);
    expect(formatClock(65.9)).toBe('01:05');
  });
  it('marks a voice note that a link had to leave out', async () => {
    const tree = seedTree('vi');
    tree.cards[0].audio = 'data:audio/mp4;base64,AAAA';
    const { data, droppedAudio } = await encodeTree(tree);
    const back = await decodeTree(data);
    expect([droppedAudio, back.cards[0].audio, back.cards[0].audioOmitted, back.cards[1].audioOmitted]).toEqual([1, undefined, true, undefined]);
    const merged = mergeTrees(tree, back);
    expect([merged.cards[0].audio, merged.cards[0].audioOmitted]).toEqual([tree.cards[0].audio, undefined]);
  });
});
