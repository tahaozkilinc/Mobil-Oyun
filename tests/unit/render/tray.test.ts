import { describe, expect, it } from 'vitest';
import { activeFrame, trayPlace } from '../../../src/render/benchView';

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

describe('activeFrame', () => {
  const slab = { minX: 0, minY: 0, maxX: 1, maxY: 1 };

  it('frames whole-ish pieces on their slab so the ruler stays put', () => {
    expect(activeFrame(slab, { minX: 0, minY: 0, maxX: 0.7, maxY: 1 })).toEqual({ frameBounds: slab });
    expect(activeFrame(slab, { minX: 0.2, minY: 0, maxX: 0.5, maxY: 0.9 })).toEqual({ frameBounds: slab });
  });

  it('zooms in on a small offcut, centred on the offcut itself', () => {
    const own = { minX: 0.6, minY: 0.6, maxX: 1, maxY: 0.9 };
    const f = activeFrame(slab, own);
    expect(f.frameMaxScale).toBeGreaterThan(2);
    const cx = (f.frameBounds.minX + f.frameBounds.maxX) / 2;
    const cy = (f.frameBounds.minY + f.frameBounds.maxY) / 2;
    expect(cx).toBeCloseTo(0.8);
    expect(cy).toBeCloseTo(0.75);
    expect(f.frameBounds.minX).toBeLessThan(own.minX);
    expect(f.frameBounds.maxY).toBeGreaterThan(own.maxY);
  });
});
