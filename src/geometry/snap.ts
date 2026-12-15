import { RULER_STEP } from './constants';
import type { Vec2 } from './vec';
import { distance, fromAngle, lerp, vec } from './vec';

/** Player assistance for turning a rough finger gesture into a clean cut. */
export interface AssistSettings {
  /** Lines within this many degrees of a multiple of 45 degrees lock to it; 0 disables. */
  readonly angleSnapDeg: number;
  /** Max distance (tile units) to pull a boundary crossing onto a ruler tick; 0 disables. */
  readonly tickSnapRadius: number;
  /** Max distance (tile units) to pull a corner or loop centre onto the ruler grid; 0 disables. */
  readonly gridSnapRadius: number;
  /** Max distance (tile units) for an arc centre to lock onto a centre that matches an open slot. */
  readonly magnetRadius: number;
  /** Relative radius difference accepted when locking onto a known radius. */
  readonly radiusTolerance: number;
}

export type AssistLevel = 'strong' | 'normal' | 'off';

export const ASSIST_PRESETS: Readonly<Record<AssistLevel, AssistSettings>> = {
  strong: {
    angleSnapDeg: 9,
    tickSnapRadius: RULER_STEP * 0.75,
    gridSnapRadius: RULER_STEP * 1.5,
    magnetRadius: 0.14,
    radiusTolerance: 0.25,
  },
  normal: {
    angleSnapDeg: 5,
    tickSnapRadius: RULER_STEP * 0.5 + 1e-6,
    gridSnapRadius: RULER_STEP,
    magnetRadius: 0.08,
    radiusTolerance: 0.15,
  },
  off: { angleSnapDeg: 0, tickSnapRadius: 0, gridSnapRadius: 0, magnetRadius: 0, radiusTolerance: 0 },
};

const DEG = Math.PI / 180;
const SNAP_ANGLE_STEP = 45 * DEG;

export interface AngleSnap {
  readonly dir: Vec2;
  readonly snapped: boolean;
}

export function snapDirection(dir: Vec2, toleranceDeg: number): AngleSnap {
  const angle = Math.atan2(dir.y, dir.x);
  const target = Math.round(angle / SNAP_ANGLE_STEP) * SNAP_ANGLE_STEP;
  if (toleranceDeg > 0 && Math.abs(angle - target) <= toleranceDeg * DEG) {
    return { dir: exactUnitDirection(target), snapped: true };
  }
  const len = Math.hypot(dir.x, dir.y);
  return { dir: vec(dir.x / len, dir.y / len), snapped: false };
}

/** Unit vectors for multiples of 45 degrees without trigonometric noise on the axes. */
function exactUnitDirection(angle: number): Vec2 {
  const d = fromAngle(angle);
  const clean = (v: number): number =>
    Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v;
  return vec(clean(d.x), clean(d.y));
}

const quantize = (v: number, step: number): number => Math.round(v / step) * step;

export interface PointSnap {
  readonly point: Vec2;
  readonly distance: number;
}

/** Nearest ruler tick on the segment a-b (grid line crossings plus the segment ends). */
export function nearestTickOnEdge(point: Vec2, a: Vec2, b: Vec2, step = RULER_STEP): PointSnap {
  const candidates: Vec2[] = [a, b];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const kx = Math.round(point.x / step);
  const ky = Math.round(point.y / step);
  for (const k of [kx - 1, kx, kx + 1]) {
    if (Math.abs(dx) > 1e-12) {
      const t = (k * step - a.x) / dx;
      if (t >= 0 && t <= 1) candidates.push(lerp(a, b, t));
    }
  }
  for (const k of [ky - 1, ky, ky + 1]) {
    if (Math.abs(dy) > 1e-12) {
      const t = (k * step - a.y) / dy;
      if (t >= 0 && t <= 1) candidates.push(lerp(a, b, t));
    }
  }
  let best: PointSnap = { point, distance: Infinity };
  for (const c of candidates) {
    const d = distance(point, c);
    if (d < best.distance) best = { point: snapNoise(c, step), distance: d };
  }
  return best;
}

/** Removes floating point noise from coordinates that sit on the ruler grid. */
function snapNoise(p: Vec2, step: number): Vec2 {
  const fix = (v: number): number => {
    const q = quantize(v, step);
    return Math.abs(v - q) < 1e-9 ? q : v;
  };
  return vec(fix(p.x), fix(p.y));
}

export function snapToGrid(point: Vec2, radius: number, step = RULER_STEP): PointSnap {
  const target = vec(quantize(point.x, step), quantize(point.y, step));
  const d = distance(point, target);
  return d <= radius ? { point: target, distance: d } : { point, distance: Infinity };
}

export const toDegrees = (radians: number): number => radians / DEG;
