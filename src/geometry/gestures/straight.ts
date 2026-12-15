import type { BoundaryHit } from '../lineHits';
import { lineBoundaryHits } from '../lineHits';
import type { Shape } from '../shape';
import type { AssistSettings, PointSnap } from '../snap';
import { nearestTickOnEdge, snapDirection, toDegrees } from '../snap';
import type { Vec2 } from '../vec';
import { distance, midpoint, normalize, sub } from '../vec';
import type { InterpretedCut } from './types';
import { MIN_GESTURE_LENGTH } from './types';

function extremeHits(origin: Vec2, dir: Vec2, shape: Shape): [BoundaryHit, BoundaryHit] | null {
  const hits = lineBoundaryHits(origin, dir, [shape.outer]);
  if (hits.length < 2) return null;
  return [hits[0], hits[hits.length - 1]];
}

const tickFor = (hit: BoundaryHit): PointSnap => nearestTickOnEdge(hit.point, hit.edgeStart, hit.edgeEnd);

/** Normalised line angle in [0, 180) degrees, which is what a tiler reads off a protractor. */
export function lineAngleDeg(dir: Vec2): number {
  let deg = toDegrees(Math.atan2(dir.y, dir.x));
  if (deg < 0) deg += 180;
  if (deg >= 180 - 1e-9) deg -= 180;
  return Math.abs(deg) < 1e-9 ? 0 : deg;
}

/** Straight cut across the whole piece (glass cutter). */
export function interpretStraight(
  shape: Shape,
  start: Vec2,
  end: Vec2,
  assist: AssistSettings,
): InterpretedCut | null {
  if (distance(start, end) < MIN_GESTURE_LENGTH) return null;
  const angle = snapDirection(sub(end, start), assist.angleSnapDeg);
  let dir = angle.dir;
  let hits = extremeHits(midpoint(start, end), dir, shape);
  if (!hits) return null;
  let snapped = angle.snapped;

  if (assist.tickSnapRadius > 0) {
    const [first, last] = hits;
    const firstTick = tickFor(first);
    const lastTick = tickFor(last);
    if (angle.snapped) {
      const best = firstTick.distance <= lastTick.distance ? firstTick : lastTick;
      if (best.distance <= assist.tickSnapRadius) {
        hits = extremeHits(best.point, dir, shape) ?? hits;
      }
    } else {
      const a = firstTick.distance <= assist.tickSnapRadius ? firstTick.point : first.point;
      const b = lastTick.distance <= assist.tickSnapRadius ? lastTick.point : last.point;
      if (distance(a, b) > 1e-9) {
        dir = normalize(sub(b, a));
        hits = extremeHits(a, dir, shape) ?? hits;
        snapped = snapped || a !== first.point || b !== last.point;
      }
    }
  }

  const [from, to] = hits;
  return {
    kind: 'straight',
    path: { kind: 'open', points: [from.point, to.point] },
    preview: [from.point, to.point],
    lengthUnits: distance(from.point, to.point),
    angleDeg: lineAngleDeg(dir),
    snapped,
  };
}
