import type { Bounds } from './bounds';
import { boundsOf } from './bounds';
import type { Ring } from './ring';
import { cleanRing, pointInRing, ringCentroid, signedArea, withWinding } from './ring';
import type { QuarterTurns, Vec2 } from './vec';
import { add, rotateQuarter, vec } from './vec';

/** A simple polygon with optional holes. Outer ring is counter-clockwise, holes are clockwise. */
export interface Shape {
  readonly outer: Ring;
  readonly holes: readonly Ring[];
}

export function makeShape(outer: Ring, holes: readonly Ring[] = []): Shape {
  return {
    outer: withWinding(cleanRing(outer), true),
    holes: holes.map((h) => withWinding(cleanRing(h), false)),
  };
}

export function rectShape(x: number, y: number, width: number, height: number): Shape {
  return makeShape([vec(x, y), vec(x + width, y), vec(x + width, y + height), vec(x, y + height)]);
}

export function shapeArea(shape: Shape): number {
  return Math.abs(signedArea(shape.outer)) - shape.holes.reduce((sum, h) => sum + Math.abs(signedArea(h)), 0);
}

export function shapeCentroid(shape: Shape): Vec2 {
  const outerArea = Math.abs(signedArea(shape.outer));
  const outerC = ringCentroid(shape.outer);
  let cx = outerC.x * outerArea;
  let cy = outerC.y * outerArea;
  let total = outerArea;
  for (const hole of shape.holes) {
    const a = Math.abs(signedArea(hole));
    const c = ringCentroid(hole);
    cx -= c.x * a;
    cy -= c.y * a;
    total -= a;
  }
  return total > 0 ? vec(cx / total, cy / total) : outerC;
}

export const shapeBounds = (shape: Shape): Bounds => boundsOf(shape.outer);

export function pointInShape(point: Vec2, shape: Shape): boolean {
  if (!pointInRing(point, shape.outer)) return false;
  return !shape.holes.some((h) => pointInRing(point, h));
}

export function mapShape(shape: Shape, fn: (p: Vec2) => Vec2): Shape {
  return { outer: shape.outer.map(fn), holes: shape.holes.map((h) => h.map(fn)) };
}

export const translateShape = (shape: Shape, offset: Vec2): Shape => mapShape(shape, (p) => add(p, offset));

/** Rotates about the origin. Quarter turns keep the winding order, so no re-normalisation is needed. */
export const rotateShapeQuarter = (shape: Shape, turns: QuarterTurns): Shape =>
  turns === 0 ? shape : mapShape(shape, (p) => rotateQuarter(p, turns));

/** Places a shape: rotate about the origin first, then translate. */
export const placeShape = (shape: Shape, turns: QuarterTurns, offset: Vec2): Shape =>
  translateShape(rotateShapeQuarter(shape, turns), offset);

export const vertexCount = (shape: Shape): number =>
  shape.outer.length + shape.holes.reduce((s, h) => s + h.length, 0);
