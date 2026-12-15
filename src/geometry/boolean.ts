import polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping';
import type { Ring } from './ring';
import type { Shape } from './shape';
import { makeShape, shapeArea } from './shape';
import { vec } from './vec';

/** Coordinates are snapped to this grid before a retry when the clipper rejects an input. */
const RETRY_QUANTUM = 1e-9;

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
    const shape = makeShape(
      fromRing(outer),
      holes.filter((h) => h.length >= 4).map(fromRing),
    );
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

export function intersectionArea(a: Shape, b: Shape): number {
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
