// Key signatures. A key signature is a list of letters that are sharpened or
// flattened. Minor keys share the signature of their relative major.

export const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// Number of accidentals: positive = sharps, negative = flats.
const MAJOR = {
  'C': 0, 'G': 1, 'D': 2, 'A': 3, 'E': 4, 'B': 5, 'F#': 6, 'C#': 7,
  'F': -1, 'Bb': -2, 'Eb': -3, 'Ab': -4, 'Db': -5, 'Gb': -6, 'Cb': -7,
};
const MINOR = {
  'A': 0, 'E': 1, 'B': 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6, 'A#': 7,
  'D': -1, 'G': -2, 'C': -3, 'F': -4, 'Bb': -5, 'Eb': -6, 'Ab': -7,
};

/**
 * Ordered list of every key the dial can show, from seven flats to seven
 * sharps. Each step pairs the major key with its relative minor.
 */
export const KEY_LIST = (() => {
  const list = [];
  for (let n = -7; n <= 7; n++) {
    for (const [tonic, count] of Object.entries(MAJOR)) if (count === n) list.push(`${tonic} major`);
    for (const [tonic, count] of Object.entries(MINOR)) if (count === n) list.push(`${tonic} minor`);
  }
  return list;
})();

/** Normalise user input such as "g minor", "F♯ major", "Bb Major". */
export function normalizeKeyName(name) {
  if (typeof name !== 'string') return null;
  const m = name.trim().replace(/♯/g, '#').replace(/♭/g, 'b')
    .match(/^([A-Ga-g])([#b]?)\s+(major|minor)$/i);
  if (!m) return null;
  const key = `${m[1].toUpperCase()}${m[2]} ${m[3].toLowerCase()}`;
  return KEY_LIST.includes(key) ? key : null;
}

export function isValidKey(name) {
  return normalizeKeyName(name) !== null;
}

/** Signed accidental count for a key name (sharps > 0, flats < 0). */
export function accidentalCount(keyName) {
  const key = normalizeKeyName(keyName);
  if (!key) return 0;
  const [tonic, mode] = key.split(' ');
  return mode === 'major' ? MAJOR[tonic] : MINOR[tonic];
}

/** { sharps: ['F','C'], flats: [] } for a key name. */
export function signature(keyName) {
  const n = accidentalCount(keyName);
  return {
    sharps: n > 0 ? SHARP_ORDER.slice(0, n) : [],
    flats: n < 0 ? FLAT_ORDER.slice(0, -n) : [],
  };
}

/** Semitone shift the key signature applies to a letter: +1, -1, or 0. */
export function accidentalFor(letter, keyName) {
  const sig = signature(keyName);
  const L = String(letter).toUpperCase();
  if (sig.sharps.includes(L)) return 1;
  if (sig.flats.includes(L)) return -1;
  return 0;
}

/** Step through KEY_LIST, wrapping around. */
export function stepKey(keyName, delta) {
  const key = normalizeKeyName(keyName) || 'C major';
  const i = KEY_LIST.indexOf(key);
  const n = KEY_LIST.length;
  return KEY_LIST[(((i + delta) % n) + n) % n];
}

/** "2♯", "3♭" or "no sharps or flats", for labels. */
export function describeSignature(keyName) {
  const n = accidentalCount(keyName);
  if (n === 0) return 'no sharps or flats';
  if (n > 0) return `${n} sharp${n > 1 ? 's' : ''}`;
  return `${-n} flat${n < -1 ? 's' : ''}`;
}

/** Pretty label with real accidental glyphs: "F♯ major". */
export function prettyKey(keyName) {
  const key = normalizeKeyName(keyName);
  if (!key) return '';
  return key.replace(/^([A-G])#/, '$1♯').replace(/^([A-G])b/, '$1♭');
}
