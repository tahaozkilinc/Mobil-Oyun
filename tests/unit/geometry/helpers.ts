import type { Shape } from '../../../src/geometry/shape';
import { makeShape, shapeArea } from '../../../src/geometry/shape';
import type { Vec2 } from '../../../src/geometry/vec';
import { vec } from '../../../src/geometry/vec';

export const poly = (...coords: [number, number][]): Shape => makeShape(coords.map(([x, y]) => vec(x, y)));

export const unitSquare = (): Shape => poly([0, 0], [1, 0], [1, 1], [0, 1]);

export const areas = (shapes: readonly Shape[]): number[] =>
  shapes.map((s) => Math.round(shapeArea(s) * 1e6) / 1e6).sort((a, b) => a - b);

export function samplePolyline(points: readonly Vec2[], perSegment = 12): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      out.push(vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export function sampleCircleStroke(
  center: Vec2,
  radius: number,
  from: number,
  to: number,
  count = 24,
): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= count; i++) {
    const a = from + ((to - from) * i) / count;
    out.push(vec(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius));
  }
  return out;
}
