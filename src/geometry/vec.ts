export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export type QuarterTurns = 0 | 1 | 2 | 3;

export const ALL_QUARTER_TURNS: readonly QuarterTurns[] = [0, 1, 2, 3];

export const vec = (x: number, y: number): Vec2 => ({ x, y });

export const ZERO: Vec2 = vec(0, 0);

export const add = (a: Vec2, b: Vec2): Vec2 => vec(a.x + b.x, a.y + b.y);

export const sub = (a: Vec2, b: Vec2): Vec2 => vec(a.x - b.x, a.y - b.y);

export const scale = (a: Vec2, s: number): Vec2 => vec(a.x * s, a.y * s);

export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;

export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;

export const length = (a: Vec2): number => Math.hypot(a.x, a.y);

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);

export const midpoint = (a: Vec2, b: Vec2): Vec2 => lerp(a, b, 0.5);

export const perp = (a: Vec2): Vec2 => vec(-a.y, a.x);

export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x);

export const fromAngle = (radians: number, len = 1): Vec2 =>
  vec(Math.cos(radians) * len, Math.sin(radians) * len);

export function normalize(a: Vec2): Vec2 {
  const len = length(a);
  return len === 0 ? ZERO : vec(a.x / len, a.y / len);
}

/** Exact counter-clockwise rotation by multiples of 90 degrees (no trigonometric rounding). */
export function rotateQuarter(a: Vec2, turns: QuarterTurns): Vec2 {
  switch (turns) {
    case 0:
      return a;
    case 1:
      return vec(-a.y, a.x);
    case 2:
      return vec(-a.x, -a.y);
    case 3:
      return vec(a.y, -a.x);
  }
}

export const inverseQuarter = (turns: QuarterTurns): QuarterTurns => ((4 - turns) % 4) as QuarterTurns;

export function rotate(a: Vec2, radians: number): Vec2 {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return vec(a.x * c - a.y * s, a.x * s + a.y * c);
}

export const nearlyEqual = (a: Vec2, b: Vec2, tolerance: number): boolean => distance(a, b) <= tolerance;
