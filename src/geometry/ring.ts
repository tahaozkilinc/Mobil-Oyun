import { POINT_EPSILON } from './constants';
import type { Vec2 } from './vec';
import { cross, distance, sub, vec } from './vec';

/** Closed polygon ring; the closing vertex is implicit and never repeated. */
export type Ring = readonly Vec2[];

export function signedArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export const isCounterClockwise = (ring: Ring): boolean => signedArea(ring) > 0;

export function withWinding(ring: Ring, counterClockwise: boolean): Ring {
  return isCounterClockwise(ring) === counterClockwise ? ring : [...ring].reverse();
}

/** Area-weighted centroid; falls back to the vertex mean for degenerate rings. */
export function ringCentroid(ring: Ring): Vec2 {
  let cx = 0;
  let cy = 0;
  let twiceArea = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const f = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
    twiceArea += f;
  }
  if (Math.abs(twiceArea) < POINT_EPSILON) {
    const sx = ring.reduce((s, p) => s + p.x, 0);
    const sy = ring.reduce((s, p) => s + p.y, 0);
    return vec(sx / ring.length, sy / ring.length);
  }
  return vec(cx / (3 * twiceArea), cy / (3 * twiceArea));
}

/** Non-zero winding test. Points exactly on the boundary may report either side. */
export function pointInRing(point: Vec2, ring: Ring): boolean {
  let winding = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    if (a.y <= point.y) {
      if (b.y > point.y && cross(sub(b, a), sub(point, a)) > 0) winding++;
    } else if (b.y <= point.y && cross(sub(b, a), sub(point, a)) < 0) {
      winding--;
    }
  }
  return winding !== 0;
}

/** Removes repeated vertices and vertices lying on a straight line between their neighbours. */
export function cleanRing(ring: Ring, tolerance = POINT_EPSILON): Ring {
  const deduped: Vec2[] = [];
  for (const p of ring) {
    const last = deduped[deduped.length - 1];
    if (!last || distance(last, p) > tolerance) deduped.push(p);
  }
  while (deduped.length > 1 && distance(deduped[0], deduped[deduped.length - 1]) <= tolerance) {
    deduped.pop();
  }
  let changed = true;
  let points = deduped;
  while (changed && points.length > 3) {
    changed = false;
    const next: Vec2[] = [];
    for (let i = 0, n = points.length; i < n; i++) {
      const prev = points[(i - 1 + n) % n];
      const cur = points[i];
      const after = points[(i + 1) % n];
      const span = distance(prev, after);
      const deviation = span > 0 ? Math.abs(cross(sub(cur, prev), sub(after, prev))) / span : 0;
      if (deviation <= tolerance) {
        changed = true;
        continue;
      }
      next.push(cur);
    }
    points = next.length >= 3 ? next : points;
    if (next.length < 3) break;
  }
  return points;
}

export function ringPerimeter(ring: Ring): number {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i++) sum += distance(ring[i], ring[(i + 1) % n]);
  return sum;
}

export function mapRing(ring: Ring, fn: (p: Vec2) => Vec2): Ring {
  return ring.map(fn);
}

export interface RingEdge {
  readonly a: Vec2;
  readonly b: Vec2;
}

export function ringEdges(ring: Ring): RingEdge[] {
  const edges: RingEdge[] = [];
  for (let i = 0, n = ring.length; i < n; i++) edges.push({ a: ring[i], b: ring[(i + 1) % n] });
  return edges;
}
