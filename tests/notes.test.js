import { describe, it, expect } from 'vitest';
import {
  KEY_MAP, PITCH_TO_KEY, CODE_MAP, parsePitch, pitchToMidi, midiToFreq, midiToName,
  keyToMidi, pitchToKey, staffStep,
} from '../src/notes.js';
import {
  KEY_LIST, signature, accidentalFor, normalizeKeyName, stepKey, accidentalCount,
} from '../src/keysig.js';

describe('key map', () => {
  it('has sixteen keys covering G3 to A5 in first position', () => {
    expect(Object.keys(KEY_MAP)).toHaveLength(16);
    expect(KEY_MAP.z).toBe('G3');
    expect(KEY_MAP.a).toBe('D4');
    expect(KEY_MAP.q).toBe('A4');
    expect(KEY_MAP['1']).toBe('E5');
    expect(KEY_MAP['4']).toBe('A5');
  });

  it('maps each pitch name to exactly one key', () => {
    const pitches = Object.values(KEY_MAP);
    expect(new Set(pitches).size).toBe(pitches.length);
    for (const [key, pitch] of Object.entries(KEY_MAP)) expect(PITCH_TO_KEY[pitch]).toBe(key);
  });

  it('only uses natural notes, from G3 to A5', () => {
    const midis = Object.values(KEY_MAP).map(pitchToMidi).sort((a, b) => a - b);
    for (const p of Object.values(KEY_MAP)) expect(parsePitch(p).accidental).toBe(0);
    expect(midis[0]).toBe(55); // G3
    expect(midis[midis.length - 1]).toBe(81); // A5
  });

  it('has a physical-key fallback for every key', () => {
    expect(Object.values(CODE_MAP).sort()).toEqual(Object.keys(KEY_MAP).sort());
  });
});

describe('pitch math', () => {
  it('parses pitch names', () => {
    expect(parsePitch('F#5')).toMatchObject({ letter: 'F', accidental: 1, octave: 5, midi: 78 });
    expect(parsePitch('Bb4').midi).toBe(70);
    expect(parsePitch('C♯4').midi).toBe(61);
    expect(parsePitch('c4').midi).toBe(60);
    expect(parsePitch('H4')).toBeNull();
    expect(parsePitch('')).toBeNull();
    expect(parsePitch(42)).toBeNull();
  });

  it('converts to frequency', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(pitchToMidi('G3'))).toBeCloseTo(196, 0);
    expect(midiToFreq(pitchToMidi('E5'))).toBeCloseTo(659.26, 1);
  });

  it('names MIDI numbers', () => {
    expect(midiToName(60)).toBe('C4');
    expect(midiToName(78)).toBe('F#5');
  });

  it('applies the key signature and click modifiers', () => {
    expect(keyToMidi('d', 'C major')).toBe(pitchToMidi('F4'));
    expect(keyToMidi('d', 'D major')).toBe(pitchToMidi('F#4'));
    expect(keyToMidi('e', 'D major')).toBe(pitchToMidi('C#5'));
    expect(keyToMidi('e', 'D major', -1)).toBe(pitchToMidi('C5'));
    expect(keyToMidi('w', 'G minor')).toBe(pitchToMidi('Bb4'));
    expect(keyToMidi('w', 'C major', -1)).toBe(pitchToMidi('Bb4'));
    expect(keyToMidi('v', 'C major', 1)).toBe(pitchToMidi('C#4'));
    expect(keyToMidi('p', 'C major')).toBeNull();
  });

  it('tells the player which key and click play a written pitch', () => {
    expect(pitchToKey('F#5', 'G major')).toEqual({ key: '2', click: 0 });
    expect(pitchToKey('F#5', 'C major')).toEqual({ key: '2', click: 1 });
    expect(pitchToKey('C5', 'D major')).toEqual({ key: 'e', click: -1 });
    expect(pitchToKey('Bb4', 'F major')).toEqual({ key: 'w', click: 0 });
    expect(pitchToKey('B5', 'C major')).toBeNull(); // above first position
    expect(pitchToKey('F##4', 'C major')).toBeNull(); // two semitones away
  });

  it('places notes on the treble staff', () => {
    expect(staffStep('E4')).toBe(0);
    expect(staffStep('F5')).toBe(8);
    expect(staffStep('C4')).toBe(-2);
    expect(staffStep('A5')).toBe(10);
    expect(staffStep('F#5')).toBe(8);
  });
});

describe('key signatures', () => {
  it('knows major and minor signatures', () => {
    expect(signature('D major')).toEqual({ sharps: ['F', 'C'], flats: [] });
    expect(signature('G major')).toEqual({ sharps: ['F'], flats: [] });
    expect(signature('G minor')).toEqual({ sharps: [], flats: ['B', 'E'] });
    expect(signature('D minor')).toEqual({ sharps: [], flats: ['B'] });
    expect(signature('C major')).toEqual({ sharps: [], flats: [] });
    expect(accidentalCount('C# major')).toBe(7);
    expect(accidentalCount('Ab minor')).toBe(-7);
  });

  it('applies accidentals by letter', () => {
    expect(accidentalFor('F', 'D major')).toBe(1);
    expect(accidentalFor('B', 'D minor')).toBe(-1);
    expect(accidentalFor('A', 'D minor')).toBe(0);
  });

  it('normalises key names', () => {
    expect(normalizeKeyName('g minor')).toBe('G minor');
    expect(normalizeKeyName('F♯ major')).toBe('F# major');
    expect(normalizeKeyName('Bb Major')).toBe('Bb major');
    expect(normalizeKeyName('H major')).toBeNull();
    expect(normalizeKeyName('G# major')).toBeNull();
  });

  it('cycles through every key with [ and ]', () => {
    expect(KEY_LIST).toHaveLength(30);
    expect(new Set(KEY_LIST).size).toBe(30);
    expect(stepKey('D major', 1)).not.toBe('D major');
    expect(stepKey(stepKey('D major', 1), -1)).toBe('D major');
    expect(stepKey(KEY_LIST[KEY_LIST.length - 1], 1)).toBe(KEY_LIST[0]);
  });
});
