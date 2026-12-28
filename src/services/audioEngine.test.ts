// @vitest-environment jsdom
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { existsSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUNDLED_TRACK, DEFAULT_TRACK, audioEngine, isVideoTrack, resolveTrack, videoShown } from './audioEngine';

const play = vi.fn(() => Promise.resolve());
HTMLMediaElement.prototype.play = play;
HTMLMediaElement.prototype.pause = () => {};

afterEach(async () => {
  if (audioEngine.getSnapshot().playing) await audioEngine.toggle();
  audioEngine.set({ trackUrl: DEFAULT_TRACK, error: '', muted: false, volume: 0.6, backdrop: false });
  play.mockReset().mockImplementation(() => Promise.resolve());
});

describe('track address', () => {
  it('defaults to the bundled audio file, which has a URL-safe name and fits in Git', () => {
    expect(resolveTrack()).toBe(BUNDLED_TRACK);
    expect(resolveTrack('  ')).toBe(BUNDLED_TRACK);
    expect(BUNDLED_TRACK).toMatch(/^\.\/media\/[\w.-]+$/);
    const file = BUNDLED_TRACK.replace('./', 'public/');
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(50 * 1024 * 1024);
  });

  it('accepts a hosted or local override, forgiving quotes and a public/ prefix', () => {
    expect(resolveTrack(' https://cdn.example.com/a.mp4 ')).toBe('https://cdn.example.com/a.mp4');
    expect(resolveTrack('"./audio/our-song.mp3"')).toBe('./audio/our-song.mp3');
    expect(resolveTrack('public/audio/our-song.mp3')).toBe('./audio/our-song.mp3');
    expect(resolveTrack('/public/audio/our-song.mp3')).toBe('./audio/our-song.mp3');
  });

  it('offers a video backdrop only for a video', () => {
    expect([isVideoTrack('https://x.test/a.mp4?v=2'), isVideoTrack(BUNDLED_TRACK)]).toEqual([true, false]);
    audioEngine.set({ trackUrl: BUNDLED_TRACK, backdrop: true });
    expect(videoShown(audioEngine.getSnapshot())).toBe(false);
  });
});

describe('playback', () => {
  it('is audible after pressing Play, even if muted last time', async () => {
    audioEngine.set({ muted: true, volume: 0 });
    await audioEngine.toggle();
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: true, muted: false, volume: 0.6 });
    expect(audioEngine.media().muted).toBe(false);
  });

  it('reports a track that fails to load, falls back, and retries on the next Play', async () => {
    await audioEngine.toggle();
    audioEngine.media().dispatchEvent(new Event('error'));
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: true, trackUrl: '', error: 'track' });
    await audioEngine.toggle();
    await audioEngine.toggle();
    expect(audioEngine.getSnapshot()).toMatchObject({ trackUrl: DEFAULT_TRACK, error: '' });
  });

  it('falls back when play() rejects the format, and stops when autoplay is blocked', async () => {
    play.mockImplementationOnce(() => Promise.reject(new DOMException('no', 'NotSupportedError')));
    await audioEngine.toggle();
    expect(audioEngine.getSnapshot()).toMatchObject({ trackUrl: '', error: 'track' });

    await audioEngine.toggle();
    play.mockImplementationOnce(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    await audioEngine.toggle();
    await Promise.resolve();
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: false, error: '' });
  });
});

describe('firework sound', () => {
  it('plays only while audio is on and not muted', async () => {
    const started = vi.fn();
    const param = { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
    const node = () => ({ gain: param, frequency: param, type: '', buffer: null, loop: false, connect: (to: unknown) => to, start: started, stop: () => {} });
    vi.stubGlobal('AudioContext', class {
      currentTime = 0; sampleRate = 100; destination = {};
      createGain = node; createBiquadFilter = node; createOscillator = node; createBufferSource = node;
      createBuffer = () => ({ getChannelData: () => new Float32Array(400) });
      resume = () => Promise.resolve(); suspend = () => Promise.resolve();
    });
    const booms = () => { started.mockClear(); audioEngine.boom(); return started.mock.calls.length; };
    expect(booms()).toBe(0); // nothing was started yet
    await audioEngine.toggle();
    expect(booms()).toBe(2);
    audioEngine.set({ muted: true });
    expect(booms()).toBe(0);
    audioEngine.set({ muted: false });
    await audioEngine.toggle();
    expect(booms()).toBe(0);
    vi.unstubAllGlobals();
  });
});
