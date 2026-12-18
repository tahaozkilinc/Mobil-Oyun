import { describe, expect, it } from 'vitest';
import { cutShape } from '../../../src/geometry/cut';
import { findBestPlacement, gradeFit, makeFitTarget, placedShape } from '../../../src/geometry/fit';
import { rectShape, shapeArea, translateShape } from '../../../src/geometry/shape';
import { ALL_QUARTER_TURNS, vec } from '../../../src/geometry/vec';
import { intersectionArea } from '../../../src/geometry/boolean';
import { poly, unitSquare } from './helpers';

describe('fit', () => {
  it('scores an exact piece as perfect wherever the slot is', () => {
    const slot = makeFitTarget('s', rectShape(5, 3, 1, 0.375), ALL_QUARTER_TURNS);
    const piece = rectShape(0, 0, 1, 0.375);
    const p = findBestPlacement(piece, [slot])!;
    expect(p.score).toBeCloseTo(1, 6);
    expect(gradeFit(p.score)).toBe('perfect');
    expect(intersectionArea(placedShape(piece, p), slot.shape)).toBeCloseTo(0.375, 6);
  });

  it('rotates a piece by quarter turns to match', () => {
    const slot = makeFitTarget('s', rectShape(0, 0, 0.375, 1), ALL_QUARTER_TURNS);
    const p = findBestPlacement(rectShape(0, 0, 1, 0.375), [slot])!;
    expect(p.turns % 2).toBe(1);
    expect(gradeFit(p.score)).toBe('perfect');
  });

  it('respects locked orientation for patterned tiles', () => {
    const tri = poly([0, 0], [1, 0], [0, 1]);
    const slotShape = poly([1, 0], [1, 1], [0, 1]);
    const locked = findBestPlacement(tri, [makeFitTarget('s', slotShape, [0])]);
    const free = findBestPlacement(tri, [makeFitTarget('s', slotShape, ALL_QUARTER_TURNS)]);
    expect(free!.score).toBeCloseTo(1, 6);
    expect(locked === null || locked.score < 0.9).toBe(true);
  });

  it('does not accept mirror images as perfect', () => {
    const l = poly([0, 0], [1, 0], [1, 0.25], [0.25, 0.25], [0.25, 1], [0, 1]);
    const mirrored = poly([0, 0], [1, 0], [1, 1], [0.75, 1], [0.75, 0.25], [0, 0.25]);
    const p = findBestPlacement(l, [
      makeFitTarget('s', translateShape(mirrored, vec(3, 3)), ALL_QUARTER_TURNS),
    ]);
    expect(p!.score).toBeCloseTo(1, 6);
    const zShape = poly([0, 0], [0.5, 0], [0.5, 0.5], [1, 0.5], [1, 1], [0.5, 1], [0.5, 0.75], [0, 0.75]);
    const zMirror = poly([0.5, 0], [1, 0], [1, 0.75], [0.5, 0.75], [0.5, 1], [0, 1], [0, 0.5], [0.5, 0.5]);
    const pz = findBestPlacement(zShape, [makeFitTarget('z', zMirror, ALL_QUARTER_TURNS)]);
    expect(pz === null || pz.score < 0.98).toBe(true);
  });

  it('grades one ruler tick too short as good on a large slot and as no fit on a thin one', () => {
    const big = findBestPlacement(rectShape(0, 0, 1, 0.75 - 1 / 16), [
      makeFitTarget('big', rectShape(0, 0, 1, 0.75), ALL_QUARTER_TURNS),
    ])!;
    expect(gradeFit(big.score)).toBe('good');
    const thin = findBestPlacement(rectShape(0, 0, 1, 0.25 - 1 / 16), [
      makeFitTarget('thin', rectShape(0, 0, 1, 0.25), ALL_QUARTER_TURNS),
    ]);
    expect(thin === null || gradeFit(thin.score) !== 'perfect').toBe(true);
    expect(thin === null || gradeFit(thin.score) !== 'good').toBe(true);
  });

  it('does not let an uncut slab match a smaller slot', () => {
    const p = findBestPlacement(unitSquare(), [
      makeFitTarget('s', rectShape(0, 0, 1, 0.5), ALL_QUARTER_TURNS),
    ]);
    expect(p === null || p.score < 0.6).toBe(true);
  });

  it('picks the best of several slots', () => {
    const targets = [
      makeFitTarget('a', rectShape(0, 0, 1, 0.5), ALL_QUARTER_TURNS),
      makeFitTarget('b', rectShape(3, 0, 1, 0.625), ALL_QUARTER_TURNS),
    ];
    const cut = cutShape(unitSquare(), { kind: 'open', points: [vec(0, 0.625), vec(1, 0.625)] })!;
    const big = cut.pieces.find((s) => shapeArea(s) > 0.5)!;
    expect(findBestPlacement(big, targets)!.targetId).toBe('b');
  });

  it('matches a piece cut from an offset position on the plate', () => {
    const slot = makeFitTarget('s', poly([2, 2], [3, 2], [2, 3]), ALL_QUARTER_TURNS);
    const out = cutShape(rectShape(0, 0, 2, 1), { kind: 'open', points: [vec(1, 1), vec(2, 0)] })!;
    const tri = out.pieces.find((s) => Math.abs(shapeArea(s) - 0.5) < 1e-9)!;
    expect(gradeFit(findBestPlacement(tri, [slot])!.score)).toBe('perfect');
  });
});
