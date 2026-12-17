import { describe, expect, it } from 'vitest';
import { findBestPlacement, isOversize, makeFitTarget, placementGrade } from '../../../src/geometry/fit';
import { makeShape, rectShape } from '../../../src/geometry/shape';
import type { Vec2 } from '../../../src/geometry/vec';
import { ALL_QUARTER_TURNS, vec } from '../../../src/geometry/vec';

/** A unit tile with the given corners chamfered (0 bottom-left, then counter-clockwise). */
function chamfered(c: number, corners: readonly number[]): Vec2[] {
  const pts: Vec2[] = [];
  const square = [vec(0, 0), vec(1, 0), vec(1, 1), vec(0, 1)];
  square.forEach((p, i) => {
    if (!corners.includes(i)) {
      pts.push(p);
      return;
    }
    const prev = square[(i + 3) % 4];
    const next = square[(i + 1) % 4];
    const towards = (q: Vec2): Vec2 => vec(p.x + Math.sign(q.x - p.x) * c, p.y + Math.sign(q.y - p.y) * c);
    pts.push(towards(prev), towards(next));
  });
  return pts;
}

describe('overhang', () => {
  const octagon = makeFitTarget('oct', makeShape(chamfered(0.25, [0, 1, 2, 3])), ALL_QUARTER_TURNS);

  it('does not lay an octagon piece while one corner is still uncut', () => {
    // Three corners cut a little too deep, the fourth never cut.
    const piece = makeShape(chamfered(0.28, [0, 1, 2]));
    const fit = findBestPlacement(piece, [octagon]);
    expect(fit).not.toBeNull();
    expect(isOversize(fit!)).toBe(true);
    expect(placementGrade(fit!)).toBeNull();
  });

  it('lays an octagon piece once all four corners are cut', () => {
    const fit = findBestPlacement(makeShape(chamfered(0.26, [0, 1, 2, 3])), [octagon]);
    expect(fit && placementGrade(fit)).not.toBeNull();
  });

  it('still forgives a slightly off straight cut', () => {
    const target = makeFitTarget('r', rectShape(0, 0, 1, 0.6), ALL_QUARTER_TURNS);
    // A cut drawn a touch crooked: one end a little long, the other a little short.
    const crooked = makeShape([vec(0, 0), vec(1, 0), vec(1, 0.62), vec(0, 0.57)]);
    const fit = findBestPlacement(crooked, [target]);
    expect(fit && placementGrade(fit)).not.toBeNull();
  });
});
