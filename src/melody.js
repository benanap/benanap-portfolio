// Melody matching. Matching uses pitch order only and ignores rhythm.
// A melody matches when its notes are played in order with no more than
// MAX_GAP_MS between consecutive notes.

import { pitchToMidi } from './notes.js';

export const MAX_GAP_MS = 4000;

/** Convert pitch names to MIDI numbers; enharmonic spellings compare equal. */
export function melodyMidi(melody) {
  return (melody?.notes || []).map(pitchToMidi);
}

/**
 * Does the end of `history` (array of { midi, time }) play `target`
 * (array of MIDI numbers) in order, with every gap within maxGap?
 */
export function matchesTail(history, target, maxGap = MAX_GAP_MS) {
  const n = target.length;
  if (n === 0 || history.length < n) return false;
  const tail = history.slice(history.length - n);
  for (let i = 0; i < n; i++) {
    if (tail[i].midi !== target[i]) return false;
    if (i > 0 && tail[i].time - tail[i - 1].time > maxGap) return false;
  }
  return true;
}

/**
 * How many notes of `target` the player is currently partway through:
 * the longest k such that the last k notes played equal the first k notes
 * of the melody, with every gap (including the gap up to `now`) within maxGap.
 */
export function prefixProgress(history, target, now, maxGap = MAX_GAP_MS) {
  if (!target.length || !history.length) return 0;
  if (now - history[history.length - 1].time > maxGap) return 0;
  for (let k = Math.min(target.length, history.length); k > 0; k--) {
    if (matchesTail(history, target.slice(0, k), maxGap)) return k;
  }
  return 0;
}

export class MelodyMatcher {
  /**
   * @param {Array} melodies validated melodies ({ id, notes, ... })
   */
  constructor(melodies = [], maxGap = MAX_GAP_MS) {
    this.maxGap = maxGap;
    this.setMelodies(melodies);
  }

  setMelodies(melodies) {
    this.melodies = melodies
      .map((m) => ({ melody: m, midi: melodyMidi(m) }))
      .filter((m) => m.midi.length > 0 && m.midi.every((x) => x !== null));
    this.maxLen = Math.max(1, ...this.melodies.map((m) => m.midi.length));
    this.history = [];
  }

  /**
   * Record a played note. Returns the matched melody, or null.
   * When a melody matches the history is cleared, so one performance
   * opens one panel.
   */
  push(midi, time) {
    this.history.push({ midi, time });
    if (this.history.length > this.maxLen) {
      this.history.splice(0, this.history.length - this.maxLen);
    }
    // Prefer the longest melody when one melody ends another.
    const hits = this.melodies
      .filter((m) => matchesTail(this.history, m.midi, this.maxGap))
      .sort((a, b) => b.midi.length - a.midi.length);
    if (hits.length) {
      this.history = [];
      return hits[0].melody;
    }
    return null;
  }

  /** Progress through one melody, for highlighting the sheet music. */
  progress(melody, now) {
    return prefixProgress(this.history, melodyMidi(melody), now, this.maxGap);
  }

  reset() {
    this.history = [];
  }
}
