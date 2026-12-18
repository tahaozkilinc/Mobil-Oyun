import { describe, expect, it } from 'vitest';
import { computeUiScale } from '../../../src/ui/scale';

describe('interface scale', () => {
  it('keeps the designed size on ordinary phones', () => {
    for (const [w, h] of [
      [360, 640],
      [360, 800],
      [393, 873],
      [412, 915],
      [430, 932],
    ]) {
      expect(computeUiScale(w, h)).toBe(1);
    }
  });

  it('shrinks the whole interface on small or short screens instead of overflowing', () => {
    expect(computeUiScale(320, 568)).toBeCloseTo(0.88, 2);
    expect(computeUiScale(320, 480)).toBeCloseTo(0.75, 2);
    expect(computeUiScale(360, 568)).toBeCloseTo(0.88, 2);
    // Split screen: never below the readable floor.
    expect(computeUiScale(200, 300)).toBe(0.55);
  });

  it('grows a little on tablets and unfolded foldables, within a ceiling', () => {
    expect(computeUiScale(800, 1280)).toBe(1.4);
    expect(computeUiScale(884, 1104)).toBeCloseTo(1.22, 2);
    expect(computeUiScale(2000, 3000)).toBe(1.4);
  });

  it('never returns a scale that would let the 360 x 640 design overflow', () => {
    for (let w = 200; w <= 1000; w += 37) {
      for (let h = 300; h <= 1400; h += 41) {
        const s = computeUiScale(w, h);
        expect(s).toBeGreaterThanOrEqual(0.55);
        expect(s).toBeLessThanOrEqual(1.4);
        if (w / 360 >= 0.55 && h / 640 >= 0.55) {
          expect(360 * s).toBeLessThanOrEqual(Math.max(w, 360 * 0.55) + 1e-9);
          expect(640 * s).toBeLessThanOrEqual(Math.max(h, 640 * 0.55) + 1e-9);
        }
      }
    }
  });
});
