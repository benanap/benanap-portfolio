import { describe, expect, it } from 'vitest';
import { scrollProgress } from '../src/scroll-progress.js';
import { STOPS, chapterAt } from '../src/journey.js';

describe('scroll-driven Boston journey', () => {
  it('lands on the matching stop even when content makes sections unequal heights', () => {
    const offsets = [0, 800, 1700, 3000, 3850];
    offsets.forEach((offset, index) => {
      expect(scrollProgress(offset, offsets)).toBe(index / 4);
      expect(chapterAt(scrollProgress(offset, offsets))).toBe(index);
    });
  });
  it('moves continuously between stops rather than jumping at a chapter boundary', () => {
    const offsets = [0, 800, 1600, 2800, 3600];
    expect(scrollProgress(400, offsets)).toBe(0.125);
    expect(scrollProgress(2200, offsets)).toBe(0.625);
    expect(scrollProgress(1599, offsets)).toBeLessThan(scrollProgress(1600, offsets));
    expect(scrollProgress(1601, offsets)).toBeGreaterThan(scrollProgress(1600, offsets));
  });
  it('clamps browser overscroll and handles short or collapsed layouts', () => {
    expect(scrollProgress(-100, [0, 800, 1600])).toBe(0);
    expect(scrollProgress(2000, [0, 800, 1600])).toBe(1);
    expect(scrollProgress(100, [])).toBe(0);
    expect(scrollProgress(100, [0])).toBe(0);
    expect(Number.isFinite(scrollProgress(1, [0, 0, 100]))).toBe(true);
  });
  it('keeps menu anchors, locations and camera keyframes paired', () => {
    expect(STOPS.map((s) => s.id)).toEqual(['home', 'about', 'projects', 'resume', 'contact']);
    for (const stop of STOPS) {
      expect(stop.place).toBeTruthy();
      expect(stop.eye).toHaveLength(3);
      expect(stop.look).toHaveLength(3);
      expect(stop.eye.every(Number.isFinite)).toBe(true);
      expect(stop.look.every(Number.isFinite)).toBe(true);
      expect(stop.eye[1]).toBeGreaterThan(0);
    }
  });
});
