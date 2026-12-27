// Procedural voices. Each recipe connects its sources to `out`, starting at time `t`,
// and registers every node with `add` so the engine can stop and disconnect it.

const FLOOR = 0.0001;

function envelope(ctx, t, peak, decay, attack = 0.002) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(FLOOR, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(FLOOR, t + decay);
  return gain;
}

function tone({ ctx, out, add }, t, freq, peak, decay, endFreq = freq) {
  const osc = add(ctx.createOscillator());
  const gain = add(envelope(ctx, t, peak, decay));
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + decay);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + decay + 0.02);
}

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.25), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function noise({ ctx, out, add }, t, type, freq, q, peak, decay) {
  const source = add(ctx.createBufferSource());
  const filter = add(ctx.createBiquadFilter());
  const gain = add(envelope(ctx, t, peak, decay, 0.001));
  source.buffer = noiseBuffer(ctx);
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  source.connect(filter).connect(gain).connect(out);
  source.start(t);
  source.stop(t + decay + 0.02);
}

// Karplus-Strong plucked string, rendered once per pitch and context.
const pluckCache = new WeakMap();
function pluckBuffer(ctx, freq) {
  let notes = pluckCache.get(ctx);
  if (!notes) pluckCache.set(ctx, (notes = new Map()));
  let buffer = notes.get(freq);
  if (!buffer) {
    const rate = ctx.sampleRate;
    buffer = ctx.createBuffer(1, Math.ceil(rate * 2.8), rate);
    const data = buffer.getChannelData(0);
    const period = Math.max(2, Math.round(rate / freq));
    let previous = 0;
    for (let i = 0; i < period; i++) {
      previous = (previous + Math.random() * 2 - 1) / 2; // soften the pluck
      data[i] = previous;
    }
    let peak = 0;
    for (let i = 0; i < period; i++) peak = Math.max(peak, Math.abs(data[i]));
    for (let i = 0; i < period; i++) data[i] /= peak || 1;
    for (let i = period; i < data.length; i++) data[i] = 0.498 * (data[i - period] + data[i - period + 1]);
    const fade = Math.floor(rate * 0.2);
    for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
    notes.set(freq, buffer);
  }
  return buffer;
}

export function pluck({ ctx, out, add }, t, freq, peak, length = 2.6) {
  const source = add(ctx.createBufferSource());
  const gain = add(ctx.createGain());
  source.buffer = pluckBuffer(ctx, freq);
  gain.gain.setValueAtTime(peak, t);
  gain.gain.setValueAtTime(peak, t + length * 0.6);
  gain.gain.exponentialRampToValueAtTime(FLOOR, t + length);
  source.connect(gain).connect(out);
  source.start(t);
  source.stop(t + length + 0.02);
}

export const RECIPES = {
  // Wooden piece set down on a wooden board, ~90 ms.
  move(v, t, p, g) {
    noise(v, t, 'bandpass', 1700 * p, 1.2, 0.9 * g, 0.022);
    tone(v, t, 205 * p, 0.8 * g, 0.11, 165 * p);
    tone(v, t, 520 * p, 0.45 * g, 0.07, 480 * p);
  },
  // Clack of two pieces, then the heavier thud on the board, ~210 ms.
  capture(v, t, p, g) {
    noise(v, t, 'bandpass', 2700 * p, 1.6, 0.85 * g, 0.03);
    tone(v, t, 1180 * p, 0.3 * g, 0.045, 980 * p);
    noise(v, t + 0.016, 'bandpass', 1900 * p, 2, 0.5 * g, 0.028);
    tone(v, t + 0.03, 150 * p, 0.8 * g, 0.225, 88 * p);
    tone(v, t + 0.03, 340 * p, 0.34 * g, 0.14, 280 * p);
    noise(v, t + 0.03, 'lowpass', 600 * p, 0.7, 0.5 * g, 0.07);
  },
  // Sharp strike followed by two temple-block accents.
  check(v, t) {
    noise(v, t, 'highpass', 2500, 0.8, 0.5, 0.025);
    for (const [at, freq, peak] of [[0, 830, 0.55], [0.14, 1108, 0.48]]) {
      tone(v, t + at, freq * 1.08, peak, 0.16, freq);
      tone(v, t + at, freq * 2.72, peak * 0.22, 0.07);
    }
  },
  // Rising pentatonic phrase that resolves on the tonic.
  win(v, t) {
    [329.63, 392, 440, 523.25].forEach((f, i) => pluck(v, t + i * 0.17, f, 0.5, i === 3 ? 1.6 : 0.8));
    pluck(v, t + 0.51, 261.63, 0.3, 1.6);
  },
  // Slow falling phrase that stops away from the tonic.
  lose(v, t) {
    [440, 392, 329.63, 293.66].forEach((f, i) => pluck(v, t + i * 0.3, f, 0.42, i === 3 ? 1.6 : 0.9));
    pluck(v, t + 0.9, 146.83, 0.28, 1.6);
  },
};
