// Key map and pitch math. Each key is a natural note in first position.
// Sharps and flats come from the key signature and from mouse clicks.

import { accidentalFor } from './keysig.js';

/** Keyboard key -> natural pitch name, grouped by string. */
export const KEY_MAP = {
  // G string
  z: 'G3', x: 'A3', c: 'B3', v: 'C4',
  // D string
  a: 'D4', s: 'E4', d: 'F4', f: 'G4',
  // A string
  q: 'A4', w: 'B4', e: 'C5', r: 'D5',
  // E string
  1: 'E5', 2: 'F5', 3: 'G5', 4: 'A5',
};

export const STRINGS = ['G', 'D', 'A', 'E'];

/** Which string (0 = G ... 3 = E) a key plays on. */
export const KEY_STRING = {
  z: 0, x: 0, c: 0, v: 0,
  a: 1, s: 1, d: 1, f: 1,
  q: 2, w: 2, e: 2, r: 2,
  1: 3, 2: 3, 3: 3, 4: 3,
};

/** KeyboardEvent.code -> key, so Shift or Caps Lock do not break playing. */
export const CODE_MAP = {
  KeyZ: 'z', KeyX: 'x', KeyC: 'c', KeyV: 'v',
  KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f',
  KeyQ: 'q', KeyW: 'w', KeyE: 'e', KeyR: 'r',
  Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4',
};

/** Natural pitch name -> key (the inverse of KEY_MAP). */
export const PITCH_TO_KEY = Object.fromEntries(
  Object.entries(KEY_MAP).map(([k, p]) => [p, k]),
);

const LETTER_SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * Parse "F#5", "Bb4", "C♯4", "Ebb3" into its parts.
 * Returns null for anything that is not a pitch name.
 */
export function parsePitch(name) {
  if (typeof name !== 'string') return null;
  const m = name.trim().replace(/♯/g, '#').replace(/♭/g, 'b')
    .match(/^([A-Ga-g])(#{1,2}|b{1,2})?(-?\d)$/);
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const acc = m[2] ? (m[2][0] === '#' ? m[2].length : -m[2].length) : 0;
  const octave = Number(m[3]);
  const midi = 12 * (octave + 1) + LETTER_SEMITONE[letter] + acc;
  return { letter, accidental: acc, octave, midi, natural: `${letter}${octave}` };
}

export function isPitch(name) {
  return parsePitch(name) !== null;
}

export function pitchToMidi(name) {
  const p = parsePitch(name);
  return p ? p.midi : null;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi) {
  const octave = Math.floor(midi / 12) - 1;
  return `${SHARP_NAMES[((midi % 12) + 12) % 12]}${octave}`;
}

/**
 * The pitch a key sounds in a key signature, plus a click modifier
 * (-1 left click lowers, +1 right click raises).
 */
export function keyToMidi(key, keyName, modifier = 0) {
  const natural = KEY_MAP[key];
  if (!natural) return null;
  const p = parsePitch(natural);
  return p.midi + accidentalFor(p.letter, keyName) + modifier;
}

/**
 * How to play a written pitch in the current key signature.
 * Returns { key, click } where click is -1 (left click, lower),
 * +1 (right click, raise), or 0. Returns null when the pitch is outside
 * first position or needs more than one semitone of adjustment.
 */
export function pitchToKey(name, keyName) {
  const p = parsePitch(name);
  if (!p) return null;
  const key = PITCH_TO_KEY[p.natural];
  if (!key) return null;
  const click = p.accidental - accidentalFor(p.letter, keyName);
  if (click < -1 || click > 1) return null;
  return { key, click };
}

/**
 * Staff position counted in diatonic steps from the bottom line of the
 * treble staff (E4 = 0, F4 = 1, G4 = 2 ... F5 = 8).
 */
export function staffStep(name) {
  const p = parsePitch(name);
  if (!p) return null;
  return p.octave * 7 + LETTERS.indexOf(p.letter) - (4 * 7 + 2);
}

/** Hue (0-360) for a pitch class, used to tint the reveal light rings. */
export function pitchHue(midi) {
  // Walk the circle of fifths so neighbouring notes get related colours.
  const pc = ((midi % 12) + 12) % 12;
  return ((pc * 7) % 12) * 30;
}
