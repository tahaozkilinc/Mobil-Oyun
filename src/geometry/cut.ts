import { intersect, subtract } from './boolean';
import type { Bounds } from './bounds';
import { boundsCenter, boundsDiagonal, boundsOf, unionBounds } from './bounds';
import { MIN_PIECE_AREA } from './constants';
import type { Ring } from './ring';
import type { Shape } from './shape';
import { makeShape, shapeArea, shapeBounds } from './shape';
import type { Vec2 } from './vec';
import { add, angleOf, distance, fromAngle, normalize, scale, sub } from './vec';

/**
 * An open path is a polyline whose two ends are extended straight outwards until they leave the
 * piece, so the saw always finishes the cut. A closed path cuts out everything inside the loop.
 */
export type CutPath =
  | { readonly kind: 'open'; readonly points: readonly Vec2[] }
  | { readonly kind: 'closed'; readonly points: readonly Vec2[] };

export interface CutOutcome {
  readonly pieces: Shape[];
  readonly dust: Shape[];
}

const FAR_ARC_STEP = Math.PI / 18;
const FAR_MARGIN = 4;

function farRadius(bounds: Bounds, points: readonly Vec2[]): number {
  const all = unionBounds(bounds, boundsOf(points));
  return boundsDiagonal(all) * 2 + FAR_MARGIN;
}

/**
 * Region to the left of an open polyline that has been extended to infinity at both ends.
 * The region is closed by a large arc, which is far enough away to never touch the piece.
 */
export function leftRegionOfPath(points: readonly Vec2[], pieceBounds: Bounds): Ring {
  const center = boundsCenter(pieceBounds);
  const radius = farRadius(pieceBounds, points);
  const first = points[0];
  const second = points[1];
  const last = points[points.length - 1];
  const beforeLast = points[points.length - 2];
  const startDir = normalize(sub(first, second));
  const endDir = normalize(sub(last, beforeLast));
  const startFar = add(first, scale(startDir, radius));
  const endFar = add(last, scale(endDir, radius));
  const outerRadius = radius * 3;
  const startOuter = add(center, scale(normalize(sub(startFar, center)), outerRadius));
  const endOuter = add(center, scale(normalize(sub(endFar, center)), outerRadius));

  const ring: Vec2[] = [startFar, ...points, endFar, endOuter];
  const endAngle = angleOf(sub(endOuter, center));
  let startAngle = angleOf(sub(startOuter, center));
  while (startAngle <= endAngle) startAngle += Math.PI * 2;
  for (let a = endAngle + FAR_ARC_STEP; a < startAngle - FAR_ARC_STEP / 2; a += FAR_ARC_STEP) {
    ring.push(add(center, fromAngle(a, outerRadius)));
  }
  ring.push(startOuter);
  return ring;
}

function partition(shapes: Shape[]): CutOutcome {
  const pieces: Shape[] = [];
  const dust: Shape[] = [];
  for (const s of shapes) (shapeArea(s) >= MIN_PIECE_AREA ? pieces : dust).push(s);
  return { pieces, dust };
}

function hasDistinctPoints(points: readonly Vec2[]): boolean {
  for (let i = 1; i < points.length; i++) if (distance(points[i], points[i - 1]) <= 0) return false;
  return points.length >= 2;
}

/**
 * Cuts a shape along a path. Returns null when the path does not split the shape into at least
 * two pieces that are each larger than dust; a failed cut consumes nothing.
 */
export function cutShape(shape: Shape, path: CutPath): CutOutcome | null {
  if (!hasDistinctPoints(path.points)) return null;
  let inside: Shape[];
  let outside: Shape[];
  if (path.kind === 'open') {
    const region = makeShape(leftRegionOfPath(path.points, shapeBounds(shape)));
    inside = intersect(shape, region);
    outside = subtract(shape, region);
  } else {
    if (path.points.length < 3) return null;
    const loop = makeShape(path.points);
    inside = intersect(shape, loop);
    outside = subtract(shape, loop);
  }
  const insideOutcome = partition(inside);
  const outsideOutcome = partition(outside);
  if (insideOutcome.pieces.length === 0 || outsideOutcome.pieces.length === 0) return null;
  return {
    pieces: [...insideOutcome.pieces, ...outsideOutcome.pieces],
    dust: [...insideOutcome.dust, ...outsideOutcome.dust],
  };
}
