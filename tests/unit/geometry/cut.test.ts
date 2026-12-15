import { describe, expect, it } from 'vitest';
import { circleRing } from '../../../src/geometry/circle';
import { cutShape } from '../../../src/geometry/cut';
import { makeShape, shapeArea } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';
import { areas, poly, unitSquare } from './helpers';

describe('cutShape with straight lines', () => {
  it('splits a square along a vertical line', () => {
    const out = cutShape(unitSquare(), { kind: 'open', points: [vec(0.375, 0), vec(0.375, 1)] });
    expect(out).not.toBeNull();
    expect(areas(out!.pieces)).toEqual([0.375, 0.625]);
  });

  it('extends a short stroke across the whole piece', () => {
    const out = cutShape(unitSquare(), { kind: 'open', points: [vec(0.5, 0.4), vec(0.5, 0.6)] });
    expect(areas(out!.pieces)).toEqual([0.5, 0.5]);
  });

  it('gives the same result for clockwise input', () => {
    const cw = makeShape([vec(0, 0), vec(0, 1), vec(1, 1), vec(1, 0)]);
    const out = cutShape(cw, { kind: 'open', points: [vec(0, 0.25), vec(1, 0.25)] });
    expect(areas(out!.pieces)).toEqual([0.25, 0.75]);
  });

  it('cuts through opposite vertices into two triangles', () => {
    const out = cutShape(unitSquare(), { kind: 'open', points: [vec(0, 0), vec(1, 1)] });
    expect(areas(out!.pieces)).toEqual([0.5, 0.5]);
    expect(out!.pieces.every((p) => p.outer.length === 3)).toBe(true);
  });

  it('handles a line through one vertex and the middle of a side', () => {
    const out = cutShape(unitSquare(), { kind: 'open', points: [vec(0, 0), vec(1, 0.5)] });
    expect(areas(out!.pieces)).toEqual([0.25, 0.75]);
  });

  it('rejects a line that runs along an edge', () => {
    expect(cutShape(unitSquare(), { kind: 'open', points: [vec(0, 0), vec(1, 0)] })).toBeNull();
  });

  it('rejects a line that misses the piece', () => {
    expect(cutShape(unitSquare(), { kind: 'open', points: [vec(2, 0), vec(2, 1)] })).toBeNull();
  });

  it('rejects a cut that only shaves off dust', () => {
    expect(cutShape(unitSquare(), { kind: 'open', points: [vec(0.004, 0), vec(0.004, 1)] })).toBeNull();
  });

  it('rejects degenerate paths with repeated points', () => {
    expect(cutShape(unitSquare(), { kind: 'open', points: [vec(0.5, 0.5), vec(0.5, 0.5)] })).toBeNull();
  });

  it('splits a concave U into three pieces', () => {
    const u = poly([0, 0], [3, 0], [3, 2], [2, 2], [2, 1], [1, 1], [1, 2], [0, 2]);
    const out = cutShape(u, { kind: 'open', points: [vec(-1, 1.5), vec(4, 1.5)] });
    expect(out!.pieces).toHaveLength(3);
    expect(areas(out!.pieces)).toEqual([0.5, 0.5, 4]);
  });

  it('keeps total area constant', () => {
    const shape = poly([0, 0], [2, 0], [2, 1], [1, 1.5], [0, 1]);
    const out = cutShape(shape, { kind: 'open', points: [vec(0.3, -1), vec(1.7, 3)] });
    const total = [...out!.pieces, ...out!.dust].reduce((s, p) => s + shapeArea(p), 0);
    expect(total).toBeCloseTo(shapeArea(shape), 9);
  });
});

describe('cutShape with polylines and loops', () => {
  it('cuts an L-shaped notch out of a square', () => {
    const out = cutShape(unitSquare(), { kind: 'open', points: [vec(0.5, 1), vec(0.5, 0.5), vec(1, 0.5)] });
    expect(areas(out!.pieces)).toEqual([0.25, 0.75]);
    const big = out!.pieces.find((p) => shapeArea(p) > 0.5)!;
    expect(big.outer).toHaveLength(6);
  });

  it('cuts along a curved polyline', () => {
    const arc = Array.from({ length: 25 }, (_, i) => {
      const a = Math.PI + (i / 24) * (Math.PI / 2);
      return vec(1 + Math.cos(a), 1 + Math.sin(a));
    });
    const out = cutShape(unitSquare(), { kind: 'open', points: arc });
    expect(out!.pieces).toHaveLength(2);
    const quarterDisc = Math.PI / 4;
    expect(areas(out!.pieces)[0]).toBeCloseTo(1 - quarterDisc, 2);
  });

  it('cuts a round hole with a closed loop', () => {
    const hole = circleRing({ center: vec(0.5, 0.5), radius: 0.25 });
    const out = cutShape(unitSquare(), { kind: 'closed', points: hole });
    expect(out!.pieces).toHaveLength(2);
    const ring = out!.pieces.find((p) => p.holes.length === 1);
    expect(ring).toBeDefined();
    expect(shapeArea(ring!)).toBeCloseTo(1 - Math.PI * 0.0625, 2);
  });

  it('bites a corner off with a loop that crosses the edge', () => {
    const loop = [vec(0.75, 0.75), vec(1.25, 0.75), vec(1.25, 1.25), vec(0.75, 1.25)];
    const out = cutShape(unitSquare(), { kind: 'closed', points: loop });
    expect(areas(out!.pieces)).toEqual([0.0625, 0.9375]);
  });

  it('rejects a loop entirely outside the piece', () => {
    const loop = [vec(2, 2), vec(3, 2), vec(3, 3)];
    expect(cutShape(unitSquare(), { kind: 'closed', points: loop })).toBeNull();
  });
});
