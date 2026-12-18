import { describe, expect, it } from 'vitest';
import { circleRing, fitCircle, sampleArc } from '../../../src/geometry/circle';
import { distance, vec } from '../../../src/geometry/vec';

describe('circle', () => {
  it('fits a circle exactly through samples', () => {
    const pts = Array.from({ length: 12 }, (_, i) => vec(3 + 2 * Math.cos(i), -1 + 2 * Math.sin(i)));
    const fit = fitCircle(pts)!;
    expect(fit.center.x).toBeCloseTo(3, 9);
    expect(fit.center.y).toBeCloseTo(-1, 9);
    expect(fit.radius).toBeCloseTo(2, 9);
    expect(fit.rmsError).toBeLessThan(1e-9);
  });

  it('returns null for collinear points', () => {
    expect(fitCircle([vec(0, 0), vec(1, 1), vec(2, 2)])).toBeNull();
  });

  it('samples arcs on the shared angular grid', () => {
    const circle = { center: vec(0, 0), radius: 2 };
    const ring = circleRing(circle);
    const arc = sampleArc(circle, 0.01, Math.PI / 2);
    const interior = arc.slice(1, -1);
    expect(interior.length).toBeGreaterThan(10);
    for (const p of interior) expect(ring.some((q) => distance(p, q) < 1e-9)).toBe(true);
    const clockwise = sampleArc(circle, Math.PI / 2, -Math.PI / 2);
    expect(distance(clockwise[clockwise.length - 1], vec(2, 0))).toBeLessThan(1e-9);
  });
});
