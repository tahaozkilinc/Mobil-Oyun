import { describe, expect, it } from 'vitest';
import { trayPlace } from '../../../src/render/benchView';

describe('bench tray layout', () => {
  it('never lets two spare pieces share space, however many there are', () => {
    for (let count = 1; count <= 8; count++) {
      const places = Array.from({ length: count }, (_, i) => trayPlace(i, count));
      for (let i = 1; i < places.length; i++) {
        const left = places[i - 1];
        const right = places[i];
        expect(right.x - right.width / 2).toBeGreaterThanOrEqual(left.x + left.width / 2 - 1e-9);
      }
      for (const p of places) {
        expect(p.width).toBeGreaterThan(0.3);
        // Stays left of the queued slabs stacked at x = 2.6.
        expect(p.x + p.width / 2).toBeLessThan(2.3);
        expect(p.x - p.width / 2).toBeGreaterThan(-3.3);
      }
    }
  });
});
