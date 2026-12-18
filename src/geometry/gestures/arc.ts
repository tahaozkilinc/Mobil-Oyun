import type { Circle } from '../circle';
import { accumulatedSweep, fitCircle, sampleArc } from '../circle';
import { ARC_SEGMENTS_PER_TURN } from '../constants';
import { polylineLength } from '../rdp';
import type { Shape } from '../shape';
import { pointInShape } from '../shape';
import type { AssistSettings } from '../snap';
import { toDegrees } from '../snap';
import type { Vec2 } from '../vec';
import { add, distance, fromAngle, midpoint, normalize, perp, scale, sub } from '../vec';
import { interpretStraight } from './straight';
import type { InterpretedCut } from './types';
import { MIN_GESTURE_LENGTH } from './types';

/** Strokes flatter than this (radius in tile units) are cut as straight lines. */
const MAX_ARC_RADIUS = 9;
/** Fitted circles with more relative error than this are not treated as arcs. */
const MAX_RELATIVE_FIT_ERROR = 0.12;
const MAX_SWEEP = Math.PI * 1.25;
const EXTENSION_STEP = Math.PI / 90;
const MAX_EXTENSION = Math.PI / 2;
const MIN_SAMPLES = 5;
const ARC_GRID_ANGLE = (Math.PI * 2) / ARC_SEGMENTS_PER_TURN;

/** Centres and radii that would produce a piece matching an open slot, in piece coordinates. */
export interface ArcMagnet {
  readonly circles: readonly Circle[];
  readonly radii: readonly number[];
}

export const EMPTY_ARC_MAGNET: ArcMagnet = { circles: [], radii: [] };

function lockCircle(
  fit: Circle,
  samples: readonly Vec2[],
  magnet: ArcMagnet,
  assist: AssistSettings,
): Circle {
  if (assist.magnetRadius > 0) {
    let best: Circle | null = null;
    let bestDistance = assist.magnetRadius;
    for (const c of magnet.circles) {
      if (Math.abs(c.radius - fit.radius) > c.radius * assist.radiusTolerance) continue;
      const d = distance(c.center, fit.center);
      if (d <= bestDistance) {
        best = c;
        bestDistance = d;
      }
    }
    if (best) return best;
  }
  if (assist.radiusTolerance > 0) {
    const radius = magnet.radii.find((r) => Math.abs(r - fit.radius) <= r * assist.radiusTolerance);
    if (radius !== undefined) return recentre(fit, radius, samples[0], samples[samples.length - 1]);
  }
  return fit;
}

/** Keeps the chord of the drawn stroke and the bulge side, but uses the given radius. */
function recentre(fit: Circle, radius: number, a: Vec2, b: Vec2): Circle {
  const half = distance(a, b) / 2;
  if (radius <= half) return fit;
  const mid = midpoint(a, b);
  const normal = normalize(perp(sub(b, a)));
  const offset = Math.sqrt(radius * radius - half * half);
  const c1 = add(mid, scale(normal, offset));
  const c2 = add(mid, scale(normal, -offset));
  return { center: distance(c1, fit.center) <= distance(c2, fit.center) ? c1 : c2, radius };
}

const angleAt = (circle: Circle, p: Vec2): number => Math.atan2(p.y - circle.center.y, p.x - circle.center.x);

const pointAt = (circle: Circle, angle: number): Vec2 => add(circle.center, fromAngle(angle, circle.radius));

/** Grows the arc at both ends until it leaves the piece so the cut always runs edge to edge. */
function extendToEdges(shape: Shape, circle: Circle, start: number, sweep: number): [number, number] {
  const dir = Math.sign(sweep);
  let s = start;
  let e = start + sweep;
  for (
    let grown = 0;
    grown < MAX_EXTENSION && pointInShape(pointAt(circle, s), shape);
    grown += EXTENSION_STEP
  ) {
    s -= dir * EXTENSION_STEP;
  }
  for (
    let grown = 0;
    grown < MAX_EXTENSION && pointInShape(pointAt(circle, e), shape);
    grown += EXTENSION_STEP
  ) {
    e += dir * EXTENSION_STEP;
  }
  return [s, e - s];
}

/** Pushes both ends outwards onto the shared angular grid so every vertex matches the room's arcs. */
function alignToAngularGrid(start: number, sweep: number): [number, number] {
  const dir = Math.sign(sweep);
  const end = start + sweep;
  const s =
    dir > 0
      ? Math.floor(start / ARC_GRID_ANGLE) * ARC_GRID_ANGLE
      : Math.ceil(start / ARC_GRID_ANGLE) * ARC_GRID_ANGLE;
  const e =
    dir > 0
      ? Math.ceil(end / ARC_GRID_ANGLE) * ARC_GRID_ANGLE
      : Math.floor(end / ARC_GRID_ANGLE) * ARC_GRID_ANGLE;
  return [s, e - s];
}

/** Curved cut (angle grinder). Nearly straight strokes become straight cuts. */
export function interpretArc(
  shape: Shape,
  samples: readonly Vec2[],
  assist: AssistSettings,
  magnet: ArcMagnet = EMPTY_ARC_MAGNET,
): InterpretedCut | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (polylineLength(samples) < MIN_GESTURE_LENGTH) return null;
  const fit = samples.length >= MIN_SAMPLES ? fitCircle(samples) : null;
  if (!fit || fit.radius > MAX_ARC_RADIUS || fit.rmsError > fit.radius * MAX_RELATIVE_FIT_ERROR) {
    return interpretStraight(shape, first, last, assist);
  }
  const circle = lockCircle(fit, samples, magnet, assist);
  const sweep = accumulatedSweep(samples, circle.center);
  if (Math.abs(sweep) > MAX_SWEEP || Math.abs(sweep) < 1e-3) return null;
  const [rawStart, rawSweep] = extendToEdges(shape, circle, angleAt(circle, first), sweep);
  const [start, fullSweep] = alignToAngularGrid(rawStart, rawSweep);
  const points = sampleArc(circle, start, fullSweep);
  const visible = points.filter((p) => pointInShape(p, shape));
  return {
    kind: 'arc',
    path: { kind: 'open', points },
    preview: visible.length >= 2 ? visible : points,
    lengthUnits: Math.abs(fullSweep) * circle.radius,
    angleDeg: toDegrees(Math.abs(sweep)),
    snapped: circle !== fit,
  };
}
