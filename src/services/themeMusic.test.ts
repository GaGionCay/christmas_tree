// @vitest-environment jsdom
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeGeneratedTemplate, toTemplate } from '../lib/generatedTemplate';
import { DEFAULT_TRACK, TET_TRACK, TRACKS, audioEngine, musicThemeOf } from './audioEngine';

const media = () => audioEngine.media();
const playing = () => vi.spyOn(media(), 'paused', 'get').mockReturnValue(false);

beforeEach(() => {
  vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  if (audioEngine.getSnapshot().playing) await audioEngine.toggle();
  audioEngine.setTheme('noel');
  audioEngine.choose('auto');
  audioEngine.set({ muted: false, volume: 0.6 });
});

describe('the track for a theme', () => {
  it.each([
    ['Christmas', DEFAULT_TRACK], ['một đêm Noel', DEFAULT_TRACK], ['Santa', DEFAULT_TRACK], ['người tuyết', DEFAULT_TRACK], ['pine tree', DEFAULT_TRACK],
    ['Tết', TET_TRACK], ['Lunar New Year', TET_TRACK], ['cherry blossom', TET_TRACK], ['peach blossom', TET_TRACK], ['apricot blossom', TET_TRACK], ['bánh chưng', TET_TRACK], ['li xi', TET_TRACK],
  ])('%s', (prompt, url) => {
    const tpl = toTemplate(sanitizeGeneratedTemplate({}, 'vi', prompt), 'vi');
    expect(TRACKS[musicThemeOf(tpl.look.occasion)].trackUrl).toBe(url);
  });

  it('keeps the jazz for a solar New Year', () => expect(musicThemeOf('newyear')).toBe('noel'));

  it('is a file that gets deployed, under a plain name', () => {
    for (const url of [TET_TRACK, './media/holiday-jazz-ambience.m4a']) {
      expect(url).toMatch(/^\.\/media\/[\w.-]+$/);
      expect(existsSync(url.replace('./', 'public/'))).toBe(true);
    }
  });
});

describe('switching themes', () => {
  it('changes the track without starting paused music', () => {
    audioEngine.setTheme('tet');
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: false, trackUrl: TET_TRACK });
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it('fades from one to the other, still looping, with volume and mute kept', async () => {
    vi.useFakeTimers();
    audioEngine.set({ volume: 0.4 });
    await audioEngine.toggle();
    playing();
    audioEngine.setTheme('tet');
    expect(media().getAttribute('src')).toBe(DEFAULT_TRACK); // still going down
    vi.advanceTimersByTime(200);
    expect(media().volume).toBeLessThan(0.4);
    vi.advanceTimersByTime(1000);
    expect([media().getAttribute('src'), media().volume, media().loop]).toEqual([TET_TRACK, 0.4, true]);
    audioEngine.set({ muted: true });
    audioEngine.setTheme('noel');
    expect([media().getAttribute('src'), media().muted]).toEqual([DEFAULT_TRACK, true]);
  });

  it('stays put when switched back before the swap', async () => {
    vi.useFakeTimers();
    await audioEngine.toggle();
    playing();
    audioEngine.setTheme('tet');
    vi.advanceTimersByTime(100);
    audioEngine.setTheme('noel');
    vi.advanceTimersByTime(1000);
    expect([media().getAttribute('src'), media().volume]).toEqual([DEFAULT_TRACK, 0.6]);
  });

  it.each(['noel', 'synth'] as const)('leaves music picked by hand (%s) alone, until asked to follow again', (choice) => {
    audioEngine.choose(choice);
    const picked = audioEngine.getSnapshot().trackUrl;
    audioEngine.setTheme('tet');
    expect(audioEngine.getSnapshot().trackUrl).toBe(picked);
    audioEngine.choose('auto');
    expect(audioEngine.getSnapshot().trackUrl).toBe(TET_TRACK);
  });

  it('tries the next theme after a track fails', async () => {
    await audioEngine.toggle();
    media().dispatchEvent(new Event('error'));
    audioEngine.setTheme('tet');
    expect(audioEngine.getSnapshot()).toMatchObject({ trackUrl: TET_TRACK, error: '' });
  });
});
