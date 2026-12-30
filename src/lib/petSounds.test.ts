// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APART, CALL_GAP, createCalls } from './petCalls';

describe('when the pets speak up', () => {
  const run = (random = () => 0) => {
    const said: [string, number][] = [];
    let time = 0;
    const calls = createCalls((pet) => said.push([pet, time]), random);
    const live = (seconds: number, able = { cat: true, dog: true }) => {
      for (let i = 0; i < seconds * 4; i++) {
        time += 0.25;
        calls.advance(0.25, able);
      }
    };
    return { calls, said, live };
  };

  it('each calls once in a while, and never both at the same moment', () => {
    const { said, live } = run();
    live(CALL_GAP[0] - 0.5);
    expect(said).toEqual([]);
    live(3);
    expect(said.map(([pet]) => pet)).toEqual(['cat', 'dog']);
    expect(said[1][1] - said[0][1]).toBeGreaterThanOrEqual(APART);
    live(CALL_GAP[0]);
    expect(said.length).toBe(4);
  });

  it('gives each its own wait, between 40 and 90 seconds', () => {
    let n = 0;
    const { said, live } = run(() => (n++ % 2 ? 0.999 : 0));
    live(60);
    expect(said.map(([pet]) => pet)).toEqual(['cat']);
    live(31);
    expect(said.map(([pet]) => pet)).toContain('dog');
  });

  it('waits while a pet is asleep, eating or put away', () => {
    const { said, live } = run();
    live(200, { cat: false, dog: true });
    expect(said.every(([pet]) => pet === 'dog')).toBe(true);
    said.length = 0;
    live(APART + 0.25);
    expect(said[0]?.[0]).toBe('cat');
  });

  it('takes turns when both are asked for together, and counts the next idle call from then', () => {
    const { calls, said, live } = run();
    live(30);
    calls.call('cat');
    calls.call('dog');
    live(3);
    expect(said.map(([pet]) => pet)).toEqual(['cat', 'dog']);
    live(CALL_GAP[0] - 4);
    expect(said.length).toBe(2);
  });
});

/** Just enough of Web Audio to see what gets played. */
function fakeAudio() {
  const sources: { loop: boolean; stopped: boolean; loopStart: number; loopEnd: number }[] = [];
  const oscillators: unknown[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = (extra = {}) => ({ gain: param(), frequency: param(), Q: param(), type: '', connect(to: unknown) { return to; }, start() {}, stop() {}, ...extra });
  class Context {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    resume = () => Promise.resolve();
    decodeAudioData = async () => ({});
    createGain = () => node();
    createBiquadFilter = () => node();
    createOscillator = () => { const o = node(); oscillators.push(o); return o; };
    createBuffer = () => ({ getChannelData: () => new Float32Array(10) });
    createBufferSource = () => {
      const source = { loop: false, stopped: false, loopStart: 0, loopEnd: 0, buffer: null, connect() {}, start() {}, stop() { source.stopped = true; } };
      sources.push(source);
      return source;
    };
  }
  return { Context, sources, oscillators };
}

describe('the recorded voices', () => {
  let audio: ReturnType<typeof fakeAudio>;
  let fetched: string[];
  let broken = false;
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const load = async () => ({
    ...(await import('../services/petVoice')),
    ...(await import('../services/catVoice')),
    ...(await import('../services/dogVoice')),
    ...(await import('../services/audioEngine')),
  });

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    localStorage.clear();
    audio = fakeAudio();
    fetched = [];
    broken = false;
    vi.stubGlobal('AudioContext', audio.Context);
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return { ok: !broken, status: broken ? 404 : 200, arrayBuffer: async () => new ArrayBuffer(8) };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('meows and barks with the recordings, fetched once', async () => {
    const { catSays, dogSays, CLIPS } = await load();
    expect([catSays('meow'), dogSays('woof')]).toEqual([true, true]);
    await settle();
    catSays('meow');
    await settle();
    expect(audio.sources.length).toBe(3);
    expect(audio.oscillators.length).toBe(0);
    expect(fetched).toEqual([CLIPS.meow, CLIPS.bark]);
  });

  it('makes the sound itself when a recording cannot be loaded', async () => {
    broken = true;
    const { catSays, dogSays } = await load();
    catSays('meow');
    dogSays('woof');
    catSays('purr');
    await settle();
    expect(audio.sources.length).toBe(0);
    expect(audio.oscillators.length).toBeGreaterThan(4);
  });

  it('purrs once however often she is petted, and stops when the time is up', async () => {
    const { catSays, PET_PURR_SECONDS } = await load();
    catSays('purr');
    await settle();
    catSays('purr');
    catSays('purr');
    await settle();
    expect(audio.sources.map((s) => [s.loop, s.stopped, s.loopEnd - s.loopStart])).toEqual([[true, false, 4]]);
    await vi.advanceTimersByTimeAsync(PET_PURR_SECONDS * 1000 + 100);
    expect(audio.sources[0].stopped).toBe(true);
  });

  it('purrs all through a game with the yarn, without a second purr for a tap', async () => {
    const { catSays, purrWhile } = await load();
    purrWhile(true);
    await settle();
    catSays('purr');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(audio.sources.length).toBe(1);
    expect(audio.sources[0].stopped).toBe(false);
    purrWhile(false);
    expect(audio.sources[0].stopped).toBe(true);
  });

  it('keeps one purr when a hand comes back while it is still fading', async () => {
    const { purrStroke, STROKE_FADE } = await load();
    purrStroke(0.5);
    await settle();
    purrStroke(null);
    await vi.advanceTimersByTimeAsync((STROKE_FADE * 1000) / 2);
    purrStroke(0.2);
    await vi.advanceTimersByTimeAsync(STROKE_FADE * 2000);
    expect(audio.sources.map((s) => s.stopped)).toEqual([false]);
    purrStroke(null);
    await vi.advanceTimersByTimeAsync(STROKE_FADE * 1000 + 100);
    expect(audio.sources.map((s) => s.stopped)).toEqual([true]);
  });

  it('is silent when muted, with a card open or from a hidden tab', async () => {
    const { catSays, purrFor, setCardOpen, audioEngine } = await load();
    purrFor(10);
    await settle();
    setCardOpen(true);
    expect(audio.sources[0].stopped).toBe(true);
    expect(catSays('meow')).toBe(false);
    setCardOpen(false);
    // what was cut off stays off
    expect(audio.sources.length).toBe(1);
    audioEngine.set({ muted: true });
    expect([catSays('meow'), purrFor(5)]).toEqual([false, false]);
    audioEngine.set({ muted: false });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    expect(catSays('meow')).toBe(false);
    hidden.mockRestore();
    expect(catSays('meow')).toBe(true);
  });
});
