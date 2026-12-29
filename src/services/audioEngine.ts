/**
 * Background music. Each holiday has a track in public/media, streamed by one <video> element that also
 * serves as the optional backdrop when the track is a video. A soundscape synthesised with Web Audio takes
 * over when no track can be played, and supplies the fireplace, wind and card chimes.
 */
import type { Occasion } from '../types';

export type MusicTheme = 'noel' | 'tet';
/** `auto` follows the holiday of the tree on screen; the rest hold whatever the tree does. */
export type MusicChoice = 'auto' | MusicTheme | 'synth';

export interface AudioState {
  playing: boolean;
  muted: boolean;
  volume: number;
  pad: boolean;
  chimes: boolean;
  fireplace: boolean;
  snowfall: boolean;
  trackUrl: string;
  trackName: string;
  theme: MusicTheme;
  choice: MusicChoice;
  error: string;
  /** Asked to play but still downloading, as on a slow mobile network. */
  loading: boolean;
  /** Show the track's video behind the app. */
  backdrop: boolean;
}

/** Audio only and small enough for Git, so every deployment has it. The 118 MB video does not fit. */
export const BUNDLED_TRACK = './media/holiday-jazz-ambience.m4a';

/** VITE_AUDIO_TRACK_URL, forgiving stray quotes and a `public/` prefix, which is not part of the address. */
export const resolveTrack = (configured?: string) =>
  configured?.trim().replace(/^["']|["']$/g, '').replace(/^(\.?\/)?public\//, './') || BUNDLED_TRACK;

export const isVideoTrack = (url: string) => /\.(mp4|webm)([?#]|$)/i.test(url);

export const DEFAULT_TRACK: string = resolveTrack(import.meta.env.VITE_AUDIO_TRACK_URL);
export const DEFAULT_TRACK_NAME = /holiday-jazz-ambience\.\w+$/.test(DEFAULT_TRACK) ? 'Cozy Christmas Bookstore Café • Holiday Jazz' : '';
export const TET_TRACK = './media/tet-instrumental.mp3';
export const TRACKS: Record<MusicTheme, { trackUrl: string; trackName: string }> = {
  noel: { trackUrl: DEFAULT_TRACK, trackName: DEFAULT_TRACK_NAME },
  tet: { trackUrl: TET_TRACK, trackName: 'Nhạc Tết không lời • Tết về đầu ngõ' },
};
/** Solar New Year, like a tree with no holiday, keeps the jazz. */
export const musicThemeOf = (occasion?: Occasion): MusicTheme => (occasion === 'tet' ? 'tet' : 'noel');
const trackFor = (choice: MusicChoice, theme: MusicTheme) =>
  choice === 'synth' ? { trackUrl: '', trackName: '' } : TRACKS[choice === 'auto' ? theme : choice];
const FADE_MS = 400;

/** iPhone and iPad ignore a media element's volume: only the side buttons change it. */
export const volumeLocked = (() => {
  if (typeof document === 'undefined') return false;
  const probe = document.createElement('video');
  probe.volume = 0.5;
  return probe.volume !== 0.5;
})();

export const videoShown = (s: AudioState) => s.backdrop && s.trackUrl === DEFAULT_TRACK && isVideoTrack(s.trackUrl);

const PREFS_KEY = 'merryconnect.v1.audio';
function loadPrefs(): Partial<Pick<AudioState, 'volume' | 'muted' | 'backdrop'>> {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    return {
      ...(typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1 && { volume: p.volume }),
      ...(typeof p.muted === 'boolean' && { muted: p.muted }),
      ...(typeof p.backdrop === 'boolean' && { backdrop: p.backdrop }),
    };
  } catch { return {}; }
}

const CHORDS = [[196, 246.94, 293.66], [174.61, 220, 261.63], [164.81, 196, 246.94], [146.83, 196, 246.94]];
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

class AudioEngine {
  state: AudioState = {
    playing: false, muted: false, volume: 0.6, pad: true, chimes: true,
    fireplace: false, snowfall: false,
    trackUrl: DEFAULT_TRACK, trackName: DEFAULT_TRACK_NAME, theme: 'noel', choice: 'auto', error: '', loading: false, backdrop: false,
    ...loadPrefs(),
  };
  private listeners = new Set<() => void>();
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private buses = {} as Record<'pad' | 'chimes' | 'fireplace' | 'snowfall', GainNode>;
  private timer = 0;
  private nextChord = 0;
  private nextChime = 0;
  private chord = 0;
  private element?: HTMLVideoElement;
  private fader = 0;
  private fading?: 'out' | 'in';

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => void this.listeners.delete(fn); };
  getSnapshot = () => this.state;

  set(patch: Partial<AudioState>) {
    this.state = { ...this.state, ...patch };
    if ('volume' in patch || 'muted' in patch || 'backdrop' in patch) {
      const { volume, muted, backdrop } = this.state;
      try { localStorage.setItem(PREFS_KEY, JSON.stringify({ volume, muted, backdrop })); } catch { /* kept for this visit only */ }
    }
    this.apply();
    this.listeners.forEach((f) => f());
  }

  /** The tree on screen changed holiday. Music that is paused stays paused. */
  setTheme(theme: MusicTheme) {
    const { choice, theme: now } = this.state;
    if (theme === now) return;
    this.set(choice === 'auto' ? { theme, ...trackFor(choice, theme), error: '' } : { theme });
  }

  /** The visitor picked the music by hand. */
  choose(choice: MusicChoice) {
    this.set({ choice, ...trackFor(choice, this.state.theme), error: '' });
  }

  /** The one media element. Nothing is downloaded until the user presses Play. */
  media(): HTMLVideoElement {
    if (this.element) return this.element;
    const el = (this.element = document.createElement('video'));
    el.loop = true;
    el.playsInline = true;
    el.preload = 'none';
    el.onerror = () => {
      this.fail(el.dataset.url);
    };
    el.onwaiting = () => { if (this.state.playing) this.set({ loading: true }); };
    el.onplaying = () => { if (this.state.loading) this.set({ loading: false }); };
    // a phone call, unplugged headphones or a locked screen pauses the element behind our back
    el.onpause = () => {
      const { playing, muted, trackUrl } = this.state;
      // browsers pause muted video in a hidden tab and resume it themselves
      if (!playing || !el.paused || el.error || el.dataset.url !== trackUrl || (muted && document.hidden)) return;
      this.set({ playing: false, loading: false });
      void this.ctx?.suspend();
    };
    this.apply();
    return el;
  }

  /** The track cannot be played (missing, blocked, unknown format): the synthesiser takes over. */
  private fail(url?: string) {
    if (!url || url !== this.state.trackUrl) return;
    this.set({ trackUrl: '', trackName: '', error: 'track', loading: false });
  }

  async toggle() {
    if (this.state.playing) {
      this.set({ playing: false, loading: false });
      await this.ctx?.suspend();
    } else {
      this.init();
      const resumed = this.ctx?.resume();
      const { muted, volume, trackUrl, error, choice, theme } = this.state;
      // no await before this: browsers only allow playback started directly by the tap
      this.set({
        playing: true,
        error: '',
        // pressing Play asks to hear something, whatever was remembered from last time
        ...((muted || !volume) && { muted: false, volume: volume || 0.6 }),
        // try a failed track again: the network may be back
        ...(!trackUrl && error === 'track' && trackFor(choice, theme)),
      });
      await resumed;
    }
  }

  private init() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    for (const k of ['pad', 'chimes', 'fireplace', 'snowfall'] as const) {
      this.buses[k] = ctx.createGain();
      this.buses[k].connect(this.master);
    }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const crackle = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    this.noise = noise;
    const n = noise.getChannelData(0);
    const c = crackle.getChannelData(0);
    let burst = 0;
    for (let i = 0; i < n.length; i++) {
      n[i] = Math.random() * 2 - 1;
      if (Math.random() < 0.00012) burst = 0.3 + Math.random() * 0.7;
      c[i] = (Math.random() * 2 - 1) * burst;
      burst *= 0.992;
    }
    const loop = (buf: AudioBuffer, type: BiquadFilterType, freq: number, gain: number, out: GainNode) => {
      const src = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = buf; src.loop = true;
      f.type = type; f.frequency.value = freq; g.gain.value = gain;
      src.connect(f).connect(g).connect(out);
      src.start();
    };
    loop(noise, 'lowpass', 260, 0.12, this.buses.fireplace);
    loop(crackle, 'highpass', 900, 0.22, this.buses.fireplace);
    loop(noise, 'bandpass', 500, 0.05, this.buses.snowfall);
    this.nextChord = this.nextChime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 250);
  }

  private tone(freq: number, at: number, dur: number, peak: number, out: AudioNode, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + Math.min(dur * 0.35, type === 'sine' ? 0.02 : 2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private schedule() {
    const ctx = this.ctx!;
    if (!this.state.playing) return;
    if (ctx.currentTime + 1 > this.nextChord) {
      for (const f of CHORDS[this.chord++ % CHORDS.length]) {
        this.tone(f, this.nextChord, 8, 0.05, this.buses.pad, 'triangle');
        this.tone(f * 1.004, this.nextChord, 8, 0.03, this.buses.pad, 'triangle');
      }
      this.nextChord += 6.5;
    }
    if (ctx.currentTime + 1 > this.nextChime) {
      this.tone(PENTA[Math.floor(Math.random() * PENTA.length)], this.nextChime, 2.4, 0.06, this.buses.chimes);
      this.nextChime += 1.2 + Math.random() * 2.6;
    }
  }

  private apply() {
    const s = this.state;
    if (this.master) {
      this.master.gain.value = s.muted ? 0 : s.volume;
      const hasTrack = !!s.trackUrl;
      this.buses.pad.gain.value = s.pad && !hasTrack ? 1 : 0;
      // random chimes would clash with a track; card chimes go straight to master and still sound
      this.buses.chimes.gain.value = s.chimes && !hasTrack ? 1 : 0;
      this.buses.fireplace.gain.value = s.fireplace ? 1 : 0;
      this.buses.snowfall.gain.value = s.snowfall ? 1 : 0;
    }
    const el = this.element ?? (s.playing && s.trackUrl && typeof document !== 'undefined' ? this.media() : undefined);
    if (!el) return;
    el.muted = s.muted;
    if ((el.dataset.url ?? '') !== s.trackUrl) {
      // one track that can be heard gives way to another: down, swap, up
      if (s.playing && !s.muted && s.trackUrl && el.dataset.url && !el.paused && !volumeLocked) {
        if (this.fading !== 'out') {
          this.fade(el, 'out', () => {
            this.load(el);
            el.volume = 0;
            this.fade(el, 'in');
            this.apply();
          });
        }
        return;
      }
      this.stopFade();
      this.load(el);
    } else if (this.fading === 'out') this.stopFade(); // switched back before the swap
    if (!this.fading) el.volume = s.volume;
    if (s.playing && s.trackUrl) {
      const url = s.trackUrl;
      el.play()?.catch((e: DOMException) => {
        if (e.name === 'NotAllowedError') this.set({ playing: false, loading: false });
        else if (e.name === 'NotSupportedError') this.fail(url);
      });
    } else el.pause();
  }

  private load(el: HTMLVideoElement) {
    const url = this.state.trackUrl;
    el.pause();
    el.dataset.url = url;
    if (url) el.src = url;
  }

  private fade(el: HTMLVideoElement, way: 'out' | 'in', done?: () => void) {
    this.stopFade();
    this.fading = way;
    // by the clock: a hidden tab runs timers late
    const from = Date.now();
    this.fader = window.setInterval(() => {
      const k = Math.min(1, (Date.now() - from) / FADE_MS);
      el.volume = this.state.volume * (way === 'out' ? 1 - k : k);
      if (k < 1) return;
      this.stopFade();
      done?.();
    }, 40);
  }

  private stopFade() {
    clearInterval(this.fader);
    this.fading = undefined;
  }

  /** Little arpeggio for opening cards and the finale; silent unless the user started audio. */
  chime(big = false) {
    if (!this.ctx || !this.state.playing || !this.master) return;
    const notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568] : [783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, this.ctx!.currentTime + i * 0.11, 1.6, 0.14, this.master!));
  }

  /** A firework: a low thump and a fading rush of noise. Silent unless the user started audio and has not muted it. */
  boom() {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || !this.state.playing || this.state.muted) return;
    const at = ctx.currentTime;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = noise;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, at);
    filter.frequency.exponentialRampToValueAtTime(200, at + 0.8);
    gain.gain.setValueAtTime(0.35, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    src.connect(filter).connect(gain).connect(master);
    src.start(at, Math.random() * 3);
    src.stop(at + 1);
    this.tone(85, at, 0.45, 0.25, master);
  }

  dispose() { clearInterval(this.timer); this.stopFade(); void this.ctx?.close(); this.element?.pause(); this.element?.remove(); }
}

export const audioEngine = new AudioEngine();
if (import.meta.hot) import.meta.hot.dispose(() => audioEngine.dispose());
