import { describe, it, expect } from 'vitest';
import { MelodyMatcher, matchesTail, prefixProgress, MAX_GAP_MS } from '../src/melody.js';
import { pitchToMidi } from '../src/notes.js';

const PAS = { id: 'pas', reveal: 'projects', notes: ['G5', 'F#5', 'E5', 'D5', 'C5', 'C5', 'B4', 'A4', 'G4'] };
const EMPTY = { id: 'empty', reveal: 'about', notes: [] };
const SHORT = { id: 'short', reveal: 'resume', notes: ['D4', 'E4', 'F#4'] };

function play(matcher, names, start = 0, gap = 500) {
  let result = null;
  names.forEach((n, i) => {
    const r = matcher.push(pitchToMidi(n), start + i * gap);
    if (r) result = r;
  });
  return result;
}

describe('MelodyMatcher', () => {
  it('matches notes played in order, ignoring rhythm', () => {
    const m = new MelodyMatcher([PAS, EMPTY]);
    expect(play(m, PAS.notes, 0, 3900)?.id).toBe('pas');
  });

  it('accepts enharmonic spellings', () => {
    const m = new MelodyMatcher([SHORT]);
    expect(play(m, ['D4', 'E4', 'Gb4'])?.id).toBe('short');
  });

  it('fails when a gap is longer than four seconds', () => {
    const m = new MelodyMatcher([SHORT]);
    m.push(pitchToMidi('D4'), 0);
    m.push(pitchToMidi('E4'), 1000);
    expect(m.push(pitchToMidi('F#4'), 1000 + MAX_GAP_MS + 1)).toBeNull();
  });

  it('allows exactly four seconds between notes', () => {
    const m = new MelodyMatcher([SHORT]);
    expect(play(m, SHORT.notes, 0, MAX_GAP_MS)?.id).toBe('short');
  });

  it('fails when notes are out of order or wrong', () => {
    const m = new MelodyMatcher([SHORT]);
    expect(play(m, ['D4', 'F#4', 'E4'])).toBeNull();
    expect(play(m, ['D4', 'E4', 'F4'], 10000)).toBeNull();
  });

  it('matches after wrong notes and handles repeated notes', () => {
    const m = new MelodyMatcher([PAS]);
    expect(play(m, ['A4', 'G5', 'F#5', 'G5', ...PAS.notes])?.id).toBe('pas');
  });

  it('needs the repeated C5 twice', () => {
    const m = new MelodyMatcher([PAS]);
    const once = PAS.notes.filter((n, i) => i !== 5);
    expect(play(m, once)).toBeNull();
  });

  it('never matches a melody with no notes', () => {
    const m = new MelodyMatcher([EMPTY]);
    expect(m.melodies).toHaveLength(0);
    expect(play(m, ['G3', 'A3', 'B3'])).toBeNull();
  });

  it('clears history after a match so one performance opens one panel', () => {
    const m = new MelodyMatcher([SHORT]);
    expect(play(m, SHORT.notes)?.id).toBe('short');
    expect(m.push(pitchToMidi('F#4'), 5000)).toBeNull();
  });

  it('reports progress through a melody', () => {
    const m = new MelodyMatcher([PAS]);
    play(m, ['G5', 'F#5', 'E5'], 0, 500);
    expect(m.progress(PAS, 1500)).toBe(3);
    expect(m.progress(PAS, 1000 + MAX_GAP_MS + 1)).toBe(0);
  });
});

describe('helpers', () => {
  it('matchesTail and prefixProgress', () => {
    const h = [60, 62, 64].map((midi, i) => ({ midi, time: i * 100 }));
    expect(matchesTail(h, [62, 64])).toBe(true);
    expect(matchesTail(h, [60, 62])).toBe(false);
    expect(matchesTail(h, [])).toBe(false);
    expect(prefixProgress(h, [62, 64, 65], 250)).toBe(2);
    expect(prefixProgress([], [62], 0)).toBe(0);
  });
});
