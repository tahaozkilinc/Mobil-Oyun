import { fitCircle, circleRing } from '../circle';
import { maxTurnDegrees, polylineLength, resampleByLength, simplifyPolyline } from '../rdp';
import type { Shape } from '../shape';
import type { AssistSettings } from '../snap';
import { snapToGrid } from '../snap';
import type { Vec2 } from '../vec';
import { distance } from '../vec';
import type { InterpretedCut } from './types';

/** Ends closer than this share of the stroke length close the loop. */
const CLOSE_RATIO = 0.22;
const MIN_LOOP_LENGTH = 0.5;
const CIRCULAR_RELATIVE_ERROR = 0.12;
const POLYGON_SIMPLIFY_EPSILON = 0.05;
const MAX_POLYGON_VERTICES = 8;
const MIN_HOLE_RADIUS = 0.06;
/** A loop resampled to this many points turns at most ~36 degrees per window when it is round. */
const CORNER_RESAMPLE_COUNT = 40;
const CORNER_WINDOW = 2;
const CORNER_TURN_DEG = 62;

/** Squares and boxes have sharp corners; hand-drawn circles turn evenly. */
function hasCorners(samples: readonly Vec2[]): boolean {
  const uniform = resampleByLength([...samples, samples[0]], CORNER_RESAMPLE_COUNT + 1).slice(0, -1);
  return maxTurnDegrees(uniform, CORNER_WINDOW) > CORNER_TURN_DEG;
}

export const isClosedStroke = (samples: readonly Vec2[]): boolean => {
  if (samples.length < 6) return false;
  const length = polylineLength(samples);
  return (
    length >= MIN_LOOP_LENGTH && distance(samples[0], samples[samples.length - 1]) <= length * CLOSE_RATIO
  );
};

function snapRadius(radius: number, radii: readonly number[], tolerance: number): number {
  return radii.find((r) => Math.abs(r - radius) <= r * tolerance) ?? radius;
}

/** Closed cut that removes the inside of the loop (laser): circles for pipes, polygons for boxes. */
export function interpretLoop(
  _shape: Shape,
  samples: readonly Vec2[],
  assist: AssistSettings,
  holeRadii: readonly number[] = [],
): InterpretedCut | null {
  if (!isClosedStroke(samples)) return null;
  const fit = hasCorners(samples) ? null : fitCircle(samples);
  if (fit && fit.radius >= MIN_HOLE_RADIUS && fit.rmsError <= fit.radius * CIRCULAR_RELATIVE_ERROR) {
    const center =
      assist.gridSnapRadius > 0 ? snapToGrid(fit.center, assist.gridSnapRadius).point : fit.center;
    const radius =
      assist.radiusTolerance > 0 ? snapRadius(fit.radius, holeRadii, assist.radiusTolerance) : fit.radius;
    const ring = circleRing({ center, radius });
    return {
      kind: 'loop',
      path: { kind: 'closed', points: ring },
      preview: [...ring, ring[0]],
      lengthUnits: Math.PI * 2 * radius,
      angleDeg: 360,
      snapped: center !== fit.center || radius !== fit.radius,
    };
  }
  const simplified = simplifyPolyline([...samples, samples[0]], POLYGON_SIMPLIFY_EPSILON).slice(0, -1);
  if (simplified.length < 3 || simplified.length > MAX_POLYGON_VERTICES) return null;
  const vertices =
    assist.gridSnapRadius > 0
      ? simplified.map((p) => snapToGrid(p, assist.gridSnapRadius * 1.5).point)
      : simplified;
  return {
    kind: 'loop',
    path: { kind: 'closed', points: vertices },
    preview: [...vertices, vertices[0]],
    lengthUnits: polylineLength([...vertices, vertices[0]]),
    angleDeg: 360,
    snapped: vertices.some((v, i) => v !== simplified[i]),
  };
}
