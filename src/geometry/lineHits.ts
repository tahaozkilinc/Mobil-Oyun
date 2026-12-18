import type { Ring } from './ring';
import type { Vec2 } from './vec';
import { add, cross, scale, sub } from './vec';

export interface BoundaryHit {
  readonly point: Vec2;
  /** Position along the line, in multiples of the direction vector. */
  readonly t: number;
  readonly edgeStart: Vec2;
  readonly edgeEnd: Vec2;
}

const PARALLEL_EPSILON = 1e-12;
const EDGE_PARAM_EPSILON = 1e-9;
const DUPLICATE_T_EPSILON = 1e-9;

/** Intersections of the infinite line `origin + t * dir` with ring edges, sorted by t. */
export function lineBoundaryHits(origin: Vec2, dir: Vec2, rings: readonly Ring[]): BoundaryHit[] {
  const hits: BoundaryHit[] = [];
  for (const ring of rings) {
    for (let i = 0, n = ring.length; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      const edge = sub(b, a);
      const denom = cross(dir, edge);
      if (Math.abs(denom) < PARALLEL_EPSILON) continue;
      const diff = sub(a, origin);
      const t = cross(diff, edge) / denom;
      const u = cross(diff, dir) / denom;
      if (u < -EDGE_PARAM_EPSILON || u > 1 + EDGE_PARAM_EPSILON) continue;
      hits.push({ point: add(origin, scale(dir, t)), t, edgeStart: a, edgeEnd: b });
    }
  }
  hits.sort((h1, h2) => h1.t - h2.t);
  const unique: BoundaryHit[] = [];
  for (const h of hits) {
    const last = unique[unique.length - 1];
    if (!last || Math.abs(h.t - last.t) > DUPLICATE_T_EPSILON) unique.push(h);
  }
  return unique;
}

/** First boundary hit strictly ahead of the origin along the ray. */
export function firstRayHit(origin: Vec2, dir: Vec2, rings: readonly Ring[]): BoundaryHit | null {
  return lineBoundaryHits(origin, dir, rings).find((h) => h.t > DUPLICATE_T_EPSILON) ?? null;
}
