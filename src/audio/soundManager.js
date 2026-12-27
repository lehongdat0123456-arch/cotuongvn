// Web Audio engine: context lifecycle, mixer (master / SFX / BGM), settings and playback.
// It knows nothing about Xiangqi; game events are mapped to calls in gameCues.js.
import { RECIPES } from './synth.js';
import { scheduleBgm } from './bgm.js';

export const AUDIO_KEY = 'xq_audio_v1';
export const DEFAULTS = Object.freeze({ muted: false, sfxMuted: false, bgmMuted: false, sfx: 0.8, bgm: 0.25 });
const MAX_VOICES = 8;
const LOOKAHEAD = 1.5; // seconds of music scheduled ahead
const TICK = 500; // ms
const CHECK_GAP = 0.4; // seconds in which a second check cue is a duplicate
const SAME_CUE_GAP = 0.03; // identical cues closer than this would only stack into clipping
const HEADROOM = 0.8;
const VARIED = new Set(['move', 'capture']);

const clamp = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);

export function readSettings(storage) {
  const settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(storage?.getItem(AUDIO_KEY));
    for (const key of ['muted', 'sfxMuted', 'bgmMuted']) if (typeof saved?.[key] === 'boolean') settings[key] = saved[key];
    for (const key of ['sfx', 'bgm']) settings[key] = clamp(saved?.[key]) ?? settings[key];
  } catch (_) {}
  return settings;
}

const defaultContext = () => {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  return Ctor ? new Ctor({ latencyHint: 'interactive' }) : null;
};
const safeStorage = () => {
  try { return globalThis.localStorage; } catch (_) { return null; }
};
const quietly = (promise) => promise?.catch?.(() => {});

export function createSoundManager({
  createContext = defaultContext,
  storage = safeStorage(),
  documentRef = globalThis.document,
  windowRef = globalThis.window,
  random = Math.random,
} = {}) {
  const settings = readSettings(storage);
  const samples = new Map(); // name -> AudioBuffer, replaces the procedural recipe
  const voices = new Set();
  let ctx = null;
  let master = null;
  let buses = null;
  let resuming = false;
  let music = null; // { out, voices, origin, until, timer }
  const last = new Map(); // cue name -> scheduled time
  let disposed = false;

  const hidden = () => documentRef?.visibilityState === 'hidden';
  const save = () => { try { storage?.setItem(AUDIO_KEY, JSON.stringify(settings)); } catch (_) {} };

  function ramp(param, value) {
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, 0.02);
  }

  function applyMix() {
    if (!ctx) return;
    ramp(master.gain, settings.muted ? 0 : HEADROOM);
    ramp(buses.sfx.gain, settings.sfxMuted ? 0 : settings.sfx);
    ramp(buses.bgm.gain, settings.bgmMuted ? 0 : settings.bgm);
  }

  function build() {
    const next = createContext();
    if (!next) return false;
    ctx = next;
    master = ctx.createGain();
    buses = { sfx: ctx.createGain(), bgm: ctx.createGain() };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.2;
    buses.sfx.connect(master);
    buses.bgm.connect(master);
    master.connect(limiter).connect(ctx.destination);
    master.gain.value = settings.muted ? 0 : HEADROOM;
    buses.sfx.gain.value = settings.sfxMuted ? 0 : settings.sfx;
    buses.bgm.gain.value = settings.bgmMuted ? 0 : settings.bgm;
    ctx.onstatechange = () => syncMusic();
    return true;
  }

  // A voice owns its nodes and frees them when the last source ends.
  function makeVoice(destination, pool) {
    const out = ctx.createGain();
    out.connect(destination);
    const voice = { ctx, out, nodes: [out], sources: [], live: 0 };
    voice.add = (node) => {
      voice.nodes.push(node);
      if (node.start) {
        voice.sources.push(node);
        voice.live++;
        node.onended = () => { if (--voice.live === 0) release(voice, pool); };
      }
      return node;
    };
    pool.add(voice);
    return voice;
  }

  function release(voice, pool) {
    for (const node of voice.nodes) node.disconnect();
    pool.delete(voice);
  }

  function stopVoice(voice, pool, fade = 0.03) {
    const t = ctx.currentTime;
    voice.out.gain.cancelScheduledValues(t);
    voice.out.gain.setTargetAtTime(0, t, fade / 3);
    for (const source of voice.sources) {
      try { source.stop(t + fade); } catch (_) {}
    }
    pool.delete(voice); // nodes are disconnected by the pending onended callbacks
  }

  function play(name, delay = 0) {
    if (!ctx || disposed || hidden() || settings.muted || settings.sfxMuted || !settings.sfx) return false;
    if (ctx.state !== 'running' && !resuming) return false; // never queue sounds on a stalled clock
    try {
      const t = ctx.currentTime + Math.max(0, delay);
      if (Math.abs(t - (last.get(name) ?? -Infinity)) < (name === 'check' ? CHECK_GAP : SAME_CUE_GAP)) return false;
      last.set(name, t);
      while (voices.size >= MAX_VOICES) stopVoice(voices.values().next().value, voices);
      const voice = makeVoice(buses.sfx, voices);
      const vary = VARIED.has(name);
      const pitch = vary ? 1 + (random() * 2 - 1) * 0.04 : 1;
      const level = vary ? 1 + (random() * 2 - 1) * 0.05 : 1;
      const sample = samples.get(name);
      if (sample) {
        const source = voice.add(ctx.createBufferSource());
        source.buffer = sample;
        source.playbackRate.value = pitch;
        voice.out.gain.value = level;
        source.connect(voice.out);
        source.start(t);
      } else {
        RECIPES[name](voice, t, pitch, level);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function stopMusic() {
    if (!music) return;
    const { out, voices: playing, timer } = music;
    clearInterval(timer);
    for (const voice of [...playing]) stopVoice(voice, playing, 0.4);
    ramp(out.gain, 0);
    music = null;
  }

  function fillMusic() {
    if (!music || ctx.state !== 'running') return;
    const to = ctx.currentTime + LOOKAHEAD;
    const from = Math.max(music.until, ctx.currentTime);
    if (to <= from) return;
    const { origin, out, voices: playing } = music;
    const voice = makeVoice(out, playing);
    scheduleBgm(voice, origin, from, to);
    if (!voice.sources.length) release(voice, playing);
    music.until = to;
  }

  /** Starts or stops the loop so that it runs only when it can be heard. */
  function syncMusic() {
    if (!ctx || disposed) return;
    const wanted = ctx.state === 'running' && !hidden() && !settings.muted && !settings.bgmMuted && settings.bgm > 0;
    if (!wanted) {
      // While hidden the context is suspended, which freezes the loop in place.
      if (!hidden()) stopMusic();
      return;
    }
    if (music) return fillMusic();
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
    out.connect(buses.bgm);
    const origin = ctx.currentTime + 0.1;
    music = { out, voices: new Set(), origin, until: origin, timer: setInterval(fillMusic, TICK) };
    fillMusic();
  }

  /** Call from a user gesture: creates the context once, or resumes it after an interruption. */
  function unlock() {
    if (disposed || hidden()) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        music && clearInterval(music.timer);
        music = null;
        voices.clear();
        last.clear();
        if (!build()) return;
      }
      if (ctx.state !== 'running') {
        resuming = true;
        const done = () => { resuming = false; syncMusic(); };
        const pending = ctx.resume();
        if (pending?.then) pending.then(done, done);
        else done();
      } else {
        syncMusic();
      }
    } catch (_) {
      resuming = false;
    }
  }

  function onVisibility() {
    if (!ctx || ctx.state === 'closed') return;
    if (hidden()) {
      stopSfx();
      quietly(ctx.suspend());
    } else {
      quietly(ctx.resume()?.then?.(syncMusic));
    }
  }

  function stopSfx() {
    if (!ctx) return;
    for (const voice of [...voices]) stopVoice(voice, voices);
    last.clear();
  }

  // iOS Safari grants audio on touchend/click, not on touch pointerdown.
  const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];
  for (const type of GESTURES) windowRef?.addEventListener(type, unlock, true);
  documentRef?.addEventListener('visibilitychange', onVisibility);

  function change(patch) {
    Object.assign(settings, patch);
    save();
    applyMix();
    syncMusic();
  }
  const setVolume = (key) => (v) => {
    const value = clamp(Number(v));
    if (value !== null && v !== null && v !== '') change({ [key]: value });
    return settings[key];
  };

  return {
    playMove: (delay) => play('move', delay),
    playCapture: (delay) => play('capture', delay),
    playCheck: (delay) => play('check', delay),
    playWin: (delay) => play('win', delay),
    playLose: (delay) => play('lose', delay),
    toggleMute() { change({ muted: !settings.muted }); return settings.muted; },
    toggleSfx() { change({ sfxMuted: !settings.sfxMuted }); return settings.sfxMuted; },
    toggleBgm() { change({ bgmMuted: !settings.bgmMuted }); return settings.bgmMuted; },
    setSfxVolume: setVolume('sfx'),
    setBgmVolume: setVolume('bgm'),
    getSettings: () => ({ ...settings }),
    unlock,
    stopSfx,
    /** Use a decoded .mp3 / .wav instead of the procedural sound. */
    async loadSample(name, url) {
      if (!ctx || !(name in RECIPES)) return false;
      try {
        const data = await (await fetch(url)).arrayBuffer();
        samples.set(name, await ctx.decodeAudioData(data));
        return true;
      } catch (_) {
        return false;
      }
    },
    inspect: () => ({ state: ctx?.state ?? 'none', voices: voices.size, music: Boolean(music), musicVoices: music?.voices.size ?? 0 }),
    dispose() {
      if (disposed) return;
      for (const type of GESTURES) windowRef?.removeEventListener(type, unlock, true);
      documentRef?.removeEventListener('visibilitychange', onVisibility);
      stopSfx();
      stopMusic();
      disposed = true;
      if (ctx && ctx.state !== 'closed') quietly(ctx.close());
    },
  };
}

let shared = null;
/** The page's single engine instance. */
export const getSoundManager = () => (shared ||= createSoundManager());
