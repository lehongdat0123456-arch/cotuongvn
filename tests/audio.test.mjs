import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIO_KEY, DEFAULTS, createSoundManager, readSettings } from '../src/audio/soundManager.js';
import { CHECK_DELAY, cuesFor } from '../src/audio/gameCues.js';
import { BEAT, LOOP_BEATS, SCORE, scheduleBgm } from '../src/audio/bgm.js';

const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });

function fakeContext() {
  const ctx = { state: 'suspended', currentTime: 0, sampleRate: 8000, destination: {}, sources: [], connected: new Set() };
  const node = () => {
    const n = {
      gain: param(), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), playbackRate: param(),
      connect(target) { ctx.connected.add(n); return target; },
      disconnect() { ctx.connected.delete(n); },
    };
    return n;
  };
  const source = () => Object.assign(node(), { start(t) { this.at = t; ctx.sources.push(this); }, stop() {} });
  Object.assign(ctx, {
    createGain: node, createBiquadFilter: node, createDynamicsCompressor: node,
    createOscillator: source, createBufferSource: source,
    createBuffer: (_, length) => { const data = new Float32Array(length); return { getChannelData: () => data }; },
    resume: () => { ctx.state = 'running'; return Promise.resolve(); },
    suspend: () => { ctx.state = 'suspended'; return Promise.resolve(); },
    close: () => { ctx.state = 'closed'; return Promise.resolve(); },
    end() { for (const s of ctx.sources.splice(0)) s.onended?.(); },
  });
  return ctx;
}

function target() {
  const listeners = new Map();
  return {
    visibilityState: 'visible',
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
    fire: (type) => listeners.get(type)?.(),
    listeners,
  };
}
const memory = (initial) => {
  const map = new Map(initial);
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
};

function setup(storage = memory()) {
  const contexts = [];
  const documentRef = target();
  const windowRef = target();
  const sound = createSoundManager({ createContext: () => { const c = fakeContext(); contexts.push(c); return c; }, storage, documentRef, windowRef });
  return { sound, contexts, documentRef, windowRef, storage };
}

test('no context before the first gesture, and only one afterwards', (t) => {
  const { sound, contexts, windowRef } = setup();
  t.after(() => sound.dispose());
  assert.equal(sound.playMove(), false);
  assert.equal(contexts.length, 0);
  windowRef.fire('click');
  windowRef.fire('touchend');
  assert.equal(contexts.length, 1);
  assert.equal(sound.playMove(), true);
});

test('settings are clamped, persisted and survive corrupt or missing storage', (t) => {
  const { sound, storage } = setup();
  t.after(() => sound.dispose());
  assert.equal(sound.setSfxVolume(7), 1);
  assert.equal(sound.setBgmVolume(-1), 0);
  assert.equal(sound.setBgmVolume(NaN), 0);
  assert.equal(sound.setBgmVolume(null), 0);
  sound.toggleMute();
  assert.deepEqual(readSettings(storage), { ...DEFAULTS, muted: true, sfx: 1, bgm: 0 });
  assert.deepEqual(readSettings(memory([[AUDIO_KEY, '{oops']])), DEFAULTS);
  assert.deepEqual(readSettings(memory([[AUDIO_KEY, '{"sfx":"loud","muted":1,"bgm":9}']])), { ...DEFAULTS, bgm: 1 });
  assert.deepEqual(readSettings({ getItem() { throw new Error('blocked'); } }), DEFAULTS);
  assert.deepEqual(readSettings(null), DEFAULTS);
});

test('voices are capped under rapid fire and every node is released', (t) => {
  const { sound, contexts, windowRef } = setup();
  t.after(() => sound.dispose());
  windowRef.fire('click');
  sound.toggleBgm(); // effects only
  const [ctx] = contexts;
  ctx.end();
  const base = ctx.connected.size;
  for (let i = 0; i < 40; i++) {
    ctx.currentTime += 0.05;
    assert.equal(i % 2 ? sound.playCapture() : sound.playMove(), true);
  }
  assert.equal(sound.playCapture(), false); // same instant: not stacked
  assert.ok(sound.inspect().voices <= 8);
  ctx.end();
  assert.equal(sound.inspect().voices, 0);
  assert.ok(ctx.connected.size <= base + 1);
});

test('duplicate check is dropped; mute, hidden tab and suspension stay silent', (t) => {
  const { sound, contexts, windowRef, documentRef } = setup();
  t.after(() => sound.dispose());
  windowRef.fire('click');
  assert.equal(sound.playCheck(), true);
  assert.equal(sound.playCheck(), false);
  sound.toggleMute();
  assert.equal(sound.playMove(), false);
  assert.equal(sound.inspect().music, false);
  sound.toggleMute();
  assert.equal(sound.inspect().music, true);
  documentRef.visibilityState = 'hidden';
  documentRef.fire('visibilitychange');
  assert.equal(contexts[0].state, 'suspended');
  assert.equal(sound.playMove(), false);
});

test('a closed context is replaced on the next gesture; dispose removes listeners', () => {
  const { sound, contexts, windowRef, documentRef } = setup();
  windowRef.fire('click');
  contexts[0].state = 'closed';
  windowRef.fire('click');
  assert.equal(contexts.length, 2);
  sound.dispose();
  sound.dispose();
  assert.equal(windowRef.listeners.size + documentRef.listeners.size, 0);
  assert.equal(sound.playMove(), false);
});

test('missing Web Audio never throws', () => {
  for (const createContext of [() => null, () => { throw new Error('no audio'); }]) {
    const windowRef = target();
    const sound = createSoundManager({ createContext, storage: null, documentRef: target(), windowRef });
    windowRef.fire('click');
    sound.toggleMute();
    sound.setSfxVolume(0.5);
    assert.equal(sound.playWin(), false);
    sound.dispose();
  }
});

test('game results map to the right cues', () => {
  const names = (r, side) => cuesFor(r, side).map((c) => c.play);
  const move = (extra) => ({ ok: true, action: 'move', captured: null, status: 'playing', winner: null, ...extra });
  assert.deepEqual(names(move()), ['playMove']);
  assert.deepEqual(names(move({ captured: {} })), ['playCapture']);
  assert.deepEqual(cuesFor(move({ captured: {}, status: 'check' }))[1], { play: 'playCheck', delay: CHECK_DELAY });
  assert.deepEqual(names(move({ status: 'checkmate', winner: 'red' }), 'red'), ['playMove', 'playWin']);
  assert.deepEqual(names(move({ captured: {}, status: 'checkmate', winner: 'black' }), 'red'), ['playCapture', 'playLose']);
  assert.deepEqual(names({ ok: true, status: 'resigned', winner: 'black' }, null), ['playWin']);
  assert.deepEqual(names({ ok: true, status: 'draw', winner: null }), []);
  for (const r of [{ ok: false }, { ok: true, action: 'select' }, { ok: false, action: 'deselect' }, undefined]) assert.deepEqual(names(r), []);
});

test('the music loop repeats without gaps or doubled notes', () => {
  const ctx = fakeContext();
  const voice = { ctx, out: ctx.createGain(), add: (n) => n };
  const loop = LOOP_BEATS * BEAT;
  for (let from = 0; from < loop * 2; from += 0.7) scheduleBgm(voice, 0, from, Math.min(from + 0.7, loop * 2));
  assert.equal(ctx.sources.length, SCORE.length * 2);
});
