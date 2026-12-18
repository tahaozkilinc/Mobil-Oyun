import type { Ring } from './ring';
import type { Vec2 } from './vec';
import { distance, dot, lerp, sub } from './vec';

export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const lenSq = dot(ab, ab);
  if (lenSq === 0) return distance(p, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / lenSq));
  return distance(p, lerp(a, b, t));
}

export function distanceToRings(p: Vec2, rings: readonly Ring[]): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, n = ring.length; i < n; i++) {
      const d = pointSegmentDistance(p, ring[i], ring[(i + 1) % n]);
      if (d < best) best = d;
    }
  }
  return best;
}
