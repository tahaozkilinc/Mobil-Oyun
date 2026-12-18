import { firstRayHit } from '../lineHits';
import { pointToSegmentDistance, simplifyPolyline } from '../rdp';
import type { Shape } from '../shape';
import { pointInShape } from '../shape';
import type { AssistSettings } from '../snap';
import { nearestTickOnEdge, snapDirection, snapToGrid, toDegrees } from '../snap';
import type { Vec2 } from '../vec';
import { distance, dot, normalize, sub } from '../vec';
import { interpretStraight, lineAngleDeg } from './straight';
import type { InterpretedCut } from './types';
import { MIN_GESTURE_LENGTH } from './types';

/** Corner detection tolerance for the drawn path, in tile units. */
const CORNER_MIN_DEVIATION = 0.09;
const MIN_CORNER_ANGLE_DEG = 30;
const MAX_CORNER_ANGLE_DEG = 150;

function cornerOf(samples: readonly Vec2[]): Vec2 | null {
  const simplified = simplifyPolyline(samples, CORNER_MIN_DEVIATION / 2);
  if (simplified.length < 3) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  let best: Vec2 | null = null;
  let bestDistance = CORNER_MIN_DEVIATION;
  for (const p of simplified.slice(1, -1)) {
    const d = pointToSegmentDistance(p, first, last);
    if (d > bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  return best;
}

/** Walks from the corner along a direction to the piece edge, optionally snapping to a ruler tick. */
function legEnd(
  shape: Shape,
  corner: Vec2,
  dir: Vec2,
  lockDirection: boolean,
  assist: AssistSettings,
): Vec2 | null {
  const hit = firstRayHit(corner, dir, [shape.outer, ...shape.holes]);
  if (!hit) return null;
  if (lockDirection || assist.tickSnapRadius <= 0) return hit.point;
  const tick = nearestTickOnEdge(hit.point, hit.edgeStart, hit.edgeEnd);
  return tick.distance <= assist.tickSnapRadius ? tick.point : hit.point;
}

/** L-shaped stop cut with one corner inside the piece (wet saw). Falls back to a straight cut. */
export function interpretNotch(
  shape: Shape,
  samples: readonly Vec2[],
  assist: AssistSettings,
): InterpretedCut | null {
  if (samples.length < 2) return null;
  const start = samples[0];
  const end = samples[samples.length - 1];
  const rawCorner = cornerOf(samples);
  if (!rawCorner) return interpretStraight(shape, start, end, assist);
  if (
    distance(start, rawCorner) < MIN_GESTURE_LENGTH / 2 ||
    distance(end, rawCorner) < MIN_GESTURE_LENGTH / 2
  ) {
    return interpretStraight(shape, start, end, assist);
  }

  const corner = assist.gridSnapRadius > 0 ? snapToGrid(rawCorner, assist.gridSnapRadius).point : rawCorner;
  if (!pointInShape(corner, shape)) return null;

  const backSnap = snapDirection(sub(start, rawCorner), assist.angleSnapDeg);
  const forwardSnap = snapDirection(sub(end, rawCorner), assist.angleSnapDeg);
  const cosAngle = dot(backSnap.dir, forwardSnap.dir);
  const angleDeg = toDegrees(Math.acos(Math.max(-1, Math.min(1, cosAngle))));
  if (angleDeg < MIN_CORNER_ANGLE_DEG || angleDeg > MAX_CORNER_ANGLE_DEG) return null;

  const backEnd = legEnd(shape, corner, backSnap.dir, backSnap.snapped, assist);
  const forwardEnd = legEnd(shape, corner, forwardSnap.dir, forwardSnap.snapped, assist);
  if (!backEnd || !forwardEnd) return null;
  if (distance(backEnd, corner) < 1e-6 || distance(forwardEnd, corner) < 1e-6) return null;

  const points = [backEnd, corner, forwardEnd];
  return {
    kind: 'notch',
    path: { kind: 'open', points },
    preview: points,
    lengthUnits: distance(backEnd, corner) + distance(corner, forwardEnd),
    angleDeg: lineAngleDeg(normalize(sub(forwardEnd, corner))),
    snapped: backSnap.snapped || forwardSnap.snapped || corner !== rawCorner,
  };
}
