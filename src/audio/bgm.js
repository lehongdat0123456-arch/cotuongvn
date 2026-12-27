// Slow guqin / guzheng style loop on a C pentatonic (gong) scale. Note tails overlap the
// loop point, so the repeat has no seam.
import { pluck } from './synth.js';

export const BEAT = 0.95; // seconds
export const LOOP_BEATS = 32;

const C2 = 65.41, G2 = 98, A2 = 110, D3 = 146.83, E3 = 164.81, G3 = 196, A3 = 220;
const C4 = 261.63, D4 = 293.66, E4 = 329.63, G4 = 392, A4 = 440, C5 = 523.25, D5 = 587.33;

/** [beat, frequency, level] */
export const SCORE = [
  [0, C2 * 2, 0.5], [0, G4, 0.42], [2, E4, 0.3], [3, D4, 0.3], [4, E4, 0.4], [6, G3, 0.3],
  [8, A2, 0.45], [8, C5, 0.34], [9.5, A4, 0.3], [11, G4, 0.36], [14, E3, 0.3],
  [16, G2, 0.5], [16, D4, 0.4], [18, E4, 0.3], [19, G4, 0.3], [20, A4, 0.38], [22, D3, 0.3], [23, D5, 0.22],
  [24, C2 * 2, 0.45], [24, G4, 0.34], [25.5, E4, 0.3], [27, D4, 0.3], [28, C4, 0.42], [28, A3, 0.2],
];

/** Schedules the notes whose beat falls in [from, to) of an endless loop starting at `origin`. */
export function scheduleBgm(voice, origin, from, to) {
  const loop = LOOP_BEATS * BEAT;
  for (let n = Math.max(0, Math.floor((from - origin) / loop)); origin + n * loop < to; n++) {
    for (const [beat, freq, level] of SCORE) {
      const t = origin + n * loop + beat * BEAT;
      if (t >= from && t < to) pluck(voice, t, freq, level, 2.7);
    }
  }
}
