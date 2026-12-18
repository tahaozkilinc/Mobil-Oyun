import { ARC_SEGMENTS_PER_TURN } from './constants';
import type { Ring } from './ring';
import type { Vec2 } from './vec';
import { add, distance, fromAngle, vec } from './vec';

export interface Circle {
  readonly center: Vec2;
  readonly radius: number;
}

export interface CircleFit extends Circle {
  /** Root-mean-square distance of the samples from the fitted circle. */
  readonly rmsError: number;
}

const TWO_PI = Math.PI * 2;
const SEGMENT_ANGLE = TWO_PI / ARC_SEGMENTS_PER_TURN;

/** Algebraic least-squares circle fit (Kasa). Returns null for collinear or too few samples. */
export function fitCircle(points: readonly Vec2[]): CircleFit | null {
  const n = points.length;
  if (n < 3) return null;
  let mx = 0;
  let my = 0;
  for (const p of points) {
    mx += p.x;
    my += p.y;
  }
  mx /= n;
  my /= n;
  let suu = 0;
  let svv = 0;
  let suv = 0;
  let suuu = 0;
  let svvv = 0;
  let suvv = 0;
  let svuu = 0;
  for (const p of points) {
    const u = p.x - mx;
    const v = p.y - my;
    suu += u * u;
    svv += v * v;
    suv += u * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-12) return null;
  const rhsU = (suuu + suvv) / 2;
  const rhsV = (svvv + svuu) / 2;
  const uc = (rhsU * svv - rhsV * suv) / det;
  const vc = (suu * rhsV - suv * rhsU) / det;
  const center = vec(uc + mx, vc + my);
  const radius = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  let sq = 0;
  for (const p of points) {
    const d = distance(p, center) - radius;
    sq += d * d;
  }
  return { center, radius, rmsError: Math.sqrt(sq / n) };
}

export const normalizeAngle = (a: number): number => ((a % TWO_PI) + TWO_PI) % TWO_PI;

/**
 * Samples a circular arc from `start` sweeping by `sweep` radians (positive = counter-clockwise).
 * Interior vertices sit on the global angular grid so that arcs of the same circle share vertices.
 */
export function sampleArc(circle: Circle, start: number, sweep: number): Vec2[] {
  const point = (angle: number): Vec2 => add(circle.center, fromAngle(angle, circle.radius));
  const points: Vec2[] = [point(start)];
  const end = start + sweep;
  const direction = Math.sign(sweep);
  if (direction !== 0) {
    let k = direction > 0 ? Math.floor(start / SEGMENT_ANGLE) + 1 : Math.ceil(start / SEGMENT_ANGLE) - 1;
    const minGap = SEGMENT_ANGLE * 0.05;
    for (;;) {
      const angle = k * SEGMENT_ANGLE;
      if (direction > 0 ? angle >= end - minGap : angle <= end + minGap) break;
      if (Math.abs(angle - start) > minGap) points.push(point(angle));
      k += direction;
    }
  }
  points.push(point(end));
  return points;
}

export function circleRing(circle: Circle, segments = ARC_SEGMENTS_PER_TURN): Ring {
  const ring: Vec2[] = [];
  for (let i = 0; i < segments; i++)
    ring.push(add(circle.center, fromAngle((i / segments) * TWO_PI, circle.radius)));
  return ring;
}

/** Signed sweep that follows the drawing direction of the samples around the centre. */
export function accumulatedSweep(points: readonly Vec2[], center: Vec2): number {
  let sweep = 0;
  for (let i = 1; i < points.length; i++) {
    const a0 = Math.atan2(points[i - 1].y - center.y, points[i - 1].x - center.x);
    const a1 = Math.atan2(points[i].y - center.y, points[i].x - center.x);
    let d = a1 - a0;
    if (d > Math.PI) d -= TWO_PI;
    if (d < -Math.PI) d += TWO_PI;
    sweep += d;
  }
  return sweep;
}
