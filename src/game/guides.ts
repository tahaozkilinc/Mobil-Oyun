import type { InterpretedCut } from '../geometry/gestures/types';
import { pointSegmentDistance } from '../geometry/segment';
import type { Vec2 } from '../geometry/vec';
import { lerp } from '../geometry/vec';

/** A clean cut the smart magnet can pull a rough stroke onto, and the gap it works towards. */
export interface GuideCut {
  readonly slotId: string;
  readonly cut: InterpretedCut;
}

function pointToPolyline(p: Vec2, line: readonly Vec2[], closed: boolean): number {
  let best = Infinity;
  const n = line.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++)
    best = Math.min(best, pointSegmentDistance(p, line[i], line[(i + 1) % n]));
  return best;
}

/** Vertices plus edge midpoints: enough samples to compare two cut paths. */
function probes(line: readonly Vec2[], closed: boolean): Vec2[] {
  const out: Vec2[] = [...line];
  const n = line.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) out.push(lerp(line[i], line[(i + 1) % n], 0.5));
  return out;
}

/** How far apart two cuts are at their worst point (a symmetric Hausdorff distance on samples). */
export function cutGap(a: InterpretedCut, b: InterpretedCut): number {
  if (a.kind !== b.kind) return Infinity;
  const ca = a.path.kind === 'closed';
  const cb = b.path.kind === 'closed';
  let gap = 0;
  for (const p of probes(a.path.points, ca)) gap = Math.max(gap, pointToPolyline(p, b.path.points, cb));
  for (const p of probes(b.path.points, cb)) gap = Math.max(gap, pointToPolyline(p, a.path.points, ca));
  return gap;
}

export const sameCut = (a: InterpretedCut, b: InterpretedCut, tolerance = 0.02): boolean =>
  cutGap(a, b) <= tolerance;

/** The guide closest to the stroke, if it lies within the tolerance (tile units). */
export function nearestGuide(
  cut: InterpretedCut,
  guides: readonly GuideCut[],
  tolerance: number,
): GuideCut | null {
  if (tolerance <= 0) return null;
  let best: GuideCut | null = null;
  let bestGap = tolerance;
  for (const guide of guides) {
    const gap = cutGap(cut, guide.cut);
    if (gap <= bestGap) {
      best = guide;
      bestGap = gap;
    }
  }
  return best;
}

/** Point halfway along a path, used to find which piece a planned cut runs across. */
export function pathMiddle(points: readonly Vec2[]): Vec2 {
  if (points.length === 1) return points[0];
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (walked + d >= total / 2 && d > 0) return lerp(points[i - 1], points[i], (total / 2 - walked) / d);
    walked += d;
  }
  return points[points.length - 1];
}
