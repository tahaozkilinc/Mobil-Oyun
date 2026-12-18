import polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping';
import type { Ring } from './ring';
import { signedArea } from './ring';
import type { Shape } from './shape';
import { makeShape, shapeArea } from './shape';
import type { Vec2 } from './vec';
import { vec } from './vec';

/** Coordinates are snapped to this grid before a retry when the clipper rejects an input. */
const RETRY_QUANTUM = 1e-9;
/** Turns smaller than this (collinear points) do not count against convexity. */
const CONVEX_EPSILON = 1e-12;

const toPairs = (ring: Ring, quantum: number): Pair[] =>
  ring.map((p) => (quantum > 0 ? [quantize(p.x, quantum), quantize(p.y, quantum)] : [p.x, p.y]));

const quantize = (value: number, quantum: number): number => Math.round(value / quantum) * quantum;

function toPolygon(shape: Shape, quantum = 0): Polygon {
  return [toPairs(shape.outer, quantum), ...shape.holes.map((h) => toPairs(h, quantum))];
}

function fromRing(pairs: Pair[]): Ring {
  const ring = pairs.map(([x, y]) => vec(x, y));
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (ring.length > 1 && first.x === last.x && first.y === last.y) ring.pop();
  return ring;
}

function fromMultiPolygon(multi: MultiPolygon): Shape[] {
  const shapes: Shape[] = [];
  for (const poly of multi) {
    const [outer, ...holes] = poly;
    if (!outer || outer.length < 4) continue;
    const shape = makeShape(fromRing(outer), holes.filter((h) => h.length >= 4).map(fromRing));
    if (shape.outer.length >= 3 && shapeArea(shape) > 0) shapes.push(shape);
  }
  return shapes;
}

type ClipOp = (subject: Polygon, clip: Polygon) => MultiPolygon;

function runClip(op: ClipOp, a: Shape, b: Shape): Shape[] {
  try {
    return fromMultiPolygon(op(toPolygon(a), toPolygon(b)));
  } catch (firstError: unknown) {
    try {
      return fromMultiPolygon(op(toPolygon(a, RETRY_QUANTUM), toPolygon(b, RETRY_QUANTUM)));
    } catch {
      throw new GeometryError('Polygon clipping failed', firstError);
    }
  }
}

export class GeometryError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'GeometryError';
  }
}

export const intersect = (a: Shape, b: Shape): Shape[] => runClip(polygonClipping.intersection, a, b);

export const subtract = (a: Shape, b: Shape): Shape[] => runClip(polygonClipping.difference, a, b);

export const unite = (a: Shape, b: Shape): Shape[] => runClip(polygonClipping.union, a, b);

/** +1 or -1 for a convex ring (by its turning direction), 0 when it is not convex. */
function convexSign(ring: Ring): number {
  let sign = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const c = ring[(i + 2) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < CONVEX_EPSILON) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return 0;
  }
  return sign;
}

/** Sutherland-Hodgman: the part of `subject` inside the convex ring `clip` (turning `sign`). */
function clipToConvex(subject: Ring, clip: Ring, sign: number): Ring {
  let out: Vec2[] = subject.slice();
  for (let i = 0, n = clip.length; i < n && out.length > 0; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const side = (p: Vec2): number => sign * (ex * (p.y - a.y) - ey * (p.x - a.x));
    const input = out;
    out = [];
    for (let j = 0, m = input.length; j < m; j++) {
      const p = input[j];
      const q = input[(j + 1) % m];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push(vec(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t));
      }
    }
  }
  return out;
}

/**
 * Area shared by two shapes. Fit scoring calls this thousands of times while a cut is drawn, so
 * the common case (no holes, one of the two convex) uses a fast convex clip; anything else goes
 * through the general clipper.
 */
export function intersectionArea(a: Shape, b: Shape): number {
  if (a.holes.length === 0 && b.holes.length === 0) {
    const sb = convexSign(b.outer);
    if (sb !== 0) return Math.abs(signedArea(clipToConvex(a.outer, b.outer, sb)));
    const sa = convexSign(a.outer);
    if (sa !== 0) return Math.abs(signedArea(clipToConvex(b.outer, a.outer, sa)));
  }
  return intersect(a, b).reduce((sum, s) => sum + shapeArea(s), 0);
}

export function uniteAll(shapes: readonly Shape[]): Shape[] {
  if (shapes.length === 0) return [];
  try {
    const [first, ...rest] = shapes.map((s) => toPolygon(s));
    return fromMultiPolygon(polygonClipping.union(first, ...rest));
  } catch (error: unknown) {
    throw new GeometryError('Polygon union failed', error);
  }
}
