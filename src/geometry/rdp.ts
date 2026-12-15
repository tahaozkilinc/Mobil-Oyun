import type { Vec2 } from './vec';
import { cross, distance, sub } from './vec';

function pointToSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const len = distance(a, b);
  if (len === 0) return distance(p, a);
  return Math.abs(cross(sub(b, a), sub(p, a))) / len;
}

/** Ramer-Douglas-Peucker polyline simplification. */
export function simplifyPolyline(points: readonly Vec2[], epsilon: number): Vec2[] {
  if (points.length <= 2) return [...points];
  let maxDistance = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegmentDistance(points[i], first, last);
    if (d > maxDistance) {
      maxDistance = d;
      index = i;
    }
  }
  if (maxDistance <= epsilon) return [first, last];
  const left = simplifyPolyline(points.slice(0, index + 1), epsilon);
  const right = simplifyPolyline(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

export function polylineLength(points: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += distance(points[i - 1], points[i]);
  return sum;
}

export { pointToSegmentDistance };

/** Resamples a polyline to `count` points spaced evenly along its length. */
export function resampleByLength(points: readonly Vec2[], count: number): Vec2[] {
  const total = polylineLength(points);
  if (points.length < 2 || total === 0 || count < 2) return [...points];
  const step = total / (count - 1);
  const out: Vec2[] = [points[0]];
  let carried = 0;
  for (let i = 1; i < points.length && out.length < count; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segment = distance(a, b);
    let t = step - carried;
    while (t <= segment && out.length < count) {
      const f = t / segment;
      out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
      t += step;
    }
    carried = segment - (t - step);
  }
  while (out.length < count) out.push(points[points.length - 1]);
  return out;
}

/** Sharpest change of heading along a closed stroke, measured across `window` samples. */
export function maxTurnDegrees(closed: readonly Vec2[], window: number): number {
  const n = closed.length;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const prev = closed[(i - window + n) % n];
    const cur = closed[i];
    const next = closed[(i + window) % n];
    const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x);
    const a2 = Math.atan2(next.y - cur.y, next.x - cur.x);
    let d = Math.abs(a2 - a1);
    if (d > Math.PI) d = Math.PI * 2 - d;
    max = Math.max(max, (d * 180) / Math.PI);
  }
  return max;
}
