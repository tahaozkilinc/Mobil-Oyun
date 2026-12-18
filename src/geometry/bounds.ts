import type { Vec2 } from './vec';
import { vec } from './vec';

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function boundsOf(points: readonly Vec2[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export const boundsWidth = (b: Bounds): number => b.maxX - b.minX;

export const boundsHeight = (b: Bounds): number => b.maxY - b.minY;

export const boundsCenter = (b: Bounds): Vec2 => vec((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);

export const boundsDiagonal = (b: Bounds): number => Math.hypot(boundsWidth(b), boundsHeight(b));

export function boundsCorners(b: Bounds): readonly [Vec2, Vec2, Vec2, Vec2] {
  return [vec(b.minX, b.minY), vec(b.maxX, b.minY), vec(b.maxX, b.maxY), vec(b.minX, b.maxY)];
}

export function unionBounds(a: Bounds, b: Bounds): Bounds {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function expandBounds(b: Bounds, margin: number): Bounds {
  return { minX: b.minX - margin, minY: b.minY - margin, maxX: b.maxX + margin, maxY: b.maxY + margin };
}

export function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}
