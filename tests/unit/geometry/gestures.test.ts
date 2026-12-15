import { describe, expect, it } from 'vitest';
import { cutShape } from '../../../src/geometry/cut';
import { interpretArc } from '../../../src/geometry/gestures/arc';
import { interpretLoop, isClosedStroke } from '../../../src/geometry/gestures/loop';
import { interpretNotch } from '../../../src/geometry/gestures/notch';
import { interpretStraight } from '../../../src/geometry/gestures/straight';
import { shapeArea, rectShape } from '../../../src/geometry/shape';
import { ASSIST_PRESETS } from '../../../src/geometry/snap';
import { vec } from '../../../src/geometry/vec';
import { areas, sampleCircleStroke, samplePolyline, unitSquare } from './helpers';

const normal = ASSIST_PRESETS.normal;
const off = ASSIST_PRESETS.off;

describe('straight gesture', () => {
  it('ignores taps', () => {
    expect(interpretStraight(unitSquare(), vec(0.5, 0.5), vec(0.52, 0.5), normal)).toBeNull();
  });

  it('locks a nearly horizontal line and snaps it to the nearest ruler tick', () => {
    const cut = interpretStraight(unitSquare(), vec(-0.2, 0.37), vec(1.2, 0.4), normal)!;
    expect(cut.angleDeg).toBe(0);
    expect(cut.path.points[0].y).toBe(0.375);
    expect(cut.path.points[1].y).toBe(0.375);
    expect(cut.lengthUnits).toBeCloseTo(1, 9);
  });

  it('locks to 45 degrees', () => {
    const cut = interpretStraight(unitSquare(), vec(0.02, -0.01), vec(0.98, 1.02), normal)!;
    expect(cut.angleDeg).toBeCloseTo(45, 9);
    expect(areas(cutShape(unitSquare(), cut.path)!.pieces)).toEqual([0.5, 0.5]);
  });

  it('snaps both crossings of a free angle onto ticks', () => {
    const cut = interpretStraight(unitSquare(), vec(0, 0.13), vec(1, 0.62), normal)!;
    const [a, b] = cut.path.points;
    expect(a.y * 16).toBeCloseTo(Math.round(a.y * 16), 9);
    expect(b.y * 16).toBeCloseTo(Math.round(b.y * 16), 9);
  });

  it('keeps the raw line when assistance is off', () => {
    const cut = interpretStraight(unitSquare(), vec(0, 0.37), vec(1, 0.4), off)!;
    expect(cut.path.points[0].y).toBeCloseTo(0.37, 9);
    expect(cut.snapped).toBe(false);
  });

  it('allows strokes that start and end outside the piece', () => {
    const cut = interpretStraight(rectShape(0, 0, 2, 1), vec(0.5, -3), vec(0.5, 4), normal)!;
    expect(cut.lengthUnits).toBeCloseTo(1, 9);
  });

  it('returns null for a stroke beside the piece', () => {
    expect(interpretStraight(unitSquare(), vec(2, 0), vec(2, 1), normal)).toBeNull();
  });
});

describe('notch gesture', () => {
  it('turns an L stroke into a snapped two-leg cut', () => {
    const samples = samplePolyline([vec(0.49, 1.1), vec(0.51, 0.52), vec(1.15, 0.49)]);
    const cut = interpretNotch(unitSquare(), samples, normal)!;
    expect(cut.kind).toBe('notch');
    expect(cut.path.points).toHaveLength(3);
    expect(cut.path.points[1]).toEqual(vec(0.5, 0.5));
    expect(areas(cutShape(unitSquare(), cut.path)!.pieces)).toEqual([0.25, 0.75]);
  });

  it('falls back to a straight cut for a straight stroke', () => {
    const cut = interpretNotch(unitSquare(), samplePolyline([vec(0.5, -0.2), vec(0.5, 1.2)]), normal)!;
    expect(cut.kind).toBe('straight');
  });

  it('rejects a corner outside the piece', () => {
    const samples = samplePolyline([vec(1.5, 1.8), vec(1.5, 1.5), vec(1.9, 1.5)]);
    expect(interpretNotch(unitSquare(), samples, normal)).toBeNull();
  });
});

describe('arc gesture', () => {
  const pool = { center: vec(1.25, 1.25), radius: 1 };

  it('locks onto a magnet circle and cuts along it', () => {
    const stroke = sampleCircleStroke(vec(1.27, 1.22), 0.97, Math.PI * 1.02, Math.PI * 1.48);
    const cut = interpretArc(unitSquare(), stroke, normal, { circles: [pool], radii: [1] })!;
    expect(cut.kind).toBe('arc');
    expect(cut.snapped).toBe(true);
    const pieces = cutShape(unitSquare(), cut.path)!.pieces;
    expect(pieces).toHaveLength(2);
  });

  it('cuts a nearly straight stroke as a line', () => {
    const cut = interpretArc(unitSquare(), samplePolyline([vec(0.3, -0.2), vec(0.3, 1.2)]), normal)!;
    expect(cut.kind).toBe('straight');
  });
});

describe('loop gesture', () => {
  it('detects closed strokes', () => {
    expect(isClosedStroke(sampleCircleStroke(vec(0.5, 0.5), 0.2, 0, Math.PI * 1.95))).toBe(true);
    expect(isClosedStroke(sampleCircleStroke(vec(0.5, 0.5), 0.2, 0, Math.PI))).toBe(false);
  });

  it('snaps a round loop onto the grid and a known pipe radius', () => {
    const stroke = sampleCircleStroke(vec(0.51, 0.49), 0.24, 0, Math.PI * 1.97, 40);
    const cut = interpretLoop(unitSquare(), stroke, normal, [0.25])!;
    const out = cutShape(unitSquare(), cut.path)!;
    const disc = out.pieces.find((p) => p.holes.length === 0)!;
    expect(shapeArea(disc)).toBeCloseTo(Math.PI * 0.0625, 2);
  });

  it('turns a rough square loop into a snapped polygon hole', () => {
    const stroke = samplePolyline([
      vec(0.26, 0.24),
      vec(0.74, 0.26),
      vec(0.76, 0.74),
      vec(0.24, 0.76),
      vec(0.27, 0.27),
    ]);
    const cut = interpretLoop(unitSquare(), stroke, normal)!;
    expect(cut.path.points).toHaveLength(4);
    const out = cutShape(unitSquare(), cut.path)!;
    expect(areas(out.pieces)).toEqual([0.25, 0.75]);
  });
});
