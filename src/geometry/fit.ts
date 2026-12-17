import { GeometryError, intersectionArea } from './boolean';
import type { Bounds } from './bounds';
import { boundsHeight, boundsOverlap, boundsWidth } from './bounds';
import type { Shape } from './shape';
import { distanceToRings } from './segment';
import {
  placeShape,
  pointInShape,
  rotateShapeQuarter,
  shapeArea,
  shapeBounds,
  shapeCentroid,
  translateShape,
} from './shape';
import type { QuarterTurns, Vec2 } from './vec';
import { add, sub, vec } from './vec';

export const PERFECT_FIT = 0.98;
export const GOOD_FIT = 0.9;
/** A piece this close is flown to the slot to show the player how near they were, then returned. */
export const NEAR_MISS_FIT = 0.72;

export type FitGrade = 'perfect' | 'good' | 'miss';

export function gradeFit(score: number): FitGrade | null {
  if (score >= PERFECT_FIT) return 'perfect';
  if (score >= GOOD_FIT) return 'good';
  if (score >= NEAR_MISS_FIT) return 'miss';
  return null;
}

/**
 * A piece that covers its whole gap but still sticks out is unfinished: grout can fill a small gap,
 * it cannot hide an overhang. Such a piece stays on the bench for its next cut instead of being
 * graded, so a shape that takes several cuts (an octagon, a rounded corner) is never grabbed early.
 */
export const OVERSIZE_COVERAGE = 0.995;
/**
 * Farthest a corner of the piece may stick out past the gap's edge. A slightly off cut stays well
 * under it, but a corner that was never cut (an octagon's chamfer, a cabochon's round bite) does not,
 * so such a piece is sent back for its missing cut instead of being laid with a corner overhanging.
 */
export const MAX_OVERHANG = 0.07;

export interface FitTarget {
  readonly id: string;
  readonly shape: Shape;
  readonly area: number;
  readonly bounds: Bounds;
  readonly centroid: Vec2;
  readonly rotations: readonly QuarterTurns[];
}

export function makeFitTarget(id: string, shape: Shape, rotations: readonly QuarterTurns[]): FitTarget {
  return {
    id,
    shape,
    area: shapeArea(shape),
    bounds: shapeBounds(shape),
    centroid: shapeCentroid(shape),
    rotations,
  };
}

export interface FitScore {
  /** Share of the slot covered by the piece (the measure from the design brief). */
  readonly coverage: number;
  /** Share of the piece that lands inside the slot; stops an uncut slab matching every slot. */
  readonly precision: number;
  readonly score: number;
  /** How far the piece's farthest corner sticks out past the gap (only on final placements). */
  readonly overhang?: number;
}

export interface Placement extends FitScore {
  readonly targetId: string;
  readonly turns: QuarterTurns;
  /** Translation applied after rotating the piece about its local origin. */
  readonly offset: Vec2;
}

const REFINE_STEPS = [1 / 32, 1 / 64, 1 / 128, 1 / 512];
const QUICK_REFINE_STEPS = [1 / 32, 1 / 128];
const REFINE_DIRECTIONS: readonly Vec2[] = [vec(1, 0), vec(-1, 0), vec(0, 1), vec(0, -1)];
const MAX_REFINE_ITERATIONS_PER_STEP = 6;
const DIMENSION_RATIO_FLOOR = 0.6;

/** A clipping failure on a near-degenerate piece counts as no overlap rather than an error. */
function safeIntersectionArea(a: Shape, b: Shape): number {
  try {
    return intersectionArea(a, b);
  } catch (error: unknown) {
    if (error instanceof GeometryError) return 0;
    throw error;
  }
}

export function scorePlacement(pieceArea: number, placed: Shape, target: FitTarget): FitScore {
  const placedBounds = shapeBounds(placed);
  if (!boundsOverlap(placedBounds, target.bounds)) return { coverage: 0, precision: 0, score: 0 };
  const overlap = safeIntersectionArea(placed, target.shape);
  const coverage = Math.min(1, overlap / target.area);
  const precision = Math.min(1, overlap / pieceArea);
  return { coverage, precision, score: Math.min(coverage, precision) };
}

function dimensionsCompatible(piece: Bounds, target: Bounds, turns: QuarterTurns): boolean {
  const pw = turns % 2 === 0 ? boundsWidth(piece) : boundsHeight(piece);
  const ph = turns % 2 === 0 ? boundsHeight(piece) : boundsWidth(piece);
  const tw = boundsWidth(target);
  const th = boundsHeight(target);
  const ratio = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : Math.min(a, b) / Math.max(a, b));
  return ratio(pw, tw) >= DIMENSION_RATIO_FLOOR && ratio(ph, th) >= DIMENSION_RATIO_FLOOR;
}

function candidateOffsets(rotated: Shape, target: FitTarget): Vec2[] {
  const rb = shapeBounds(rotated);
  const tb = target.bounds;
  const rc = shapeCentroid(rotated);
  return [
    vec(tb.minX - rb.minX, tb.minY - rb.minY),
    vec(tb.maxX - rb.maxX, tb.maxY - rb.maxY),
    vec(tb.minX - rb.minX, tb.maxY - rb.maxY),
    vec(tb.maxX - rb.maxX, tb.minY - rb.minY),
    sub(target.centroid, rc),
  ];
}

interface Candidate {
  offset: Vec2;
  fit: FitScore;
}

function refine(
  pieceArea: number,
  rotated: Shape,
  target: FitTarget,
  start: Candidate,
  steps: readonly number[],
): Candidate {
  let best = start;
  for (const step of steps) {
    for (let iteration = 0; iteration < MAX_REFINE_ITERATIONS_PER_STEP; iteration++) {
      let improved = false;
      for (const dir of REFINE_DIRECTIONS) {
        const offset = add(best.offset, vec(dir.x * step, dir.y * step));
        const fit = scorePlacement(pieceArea, translateShape(rotated, offset), target);
        if (fit.score > best.fit.score + 1e-9) {
          best = { offset, fit };
          improved = true;
        }
      }
      if (!improved) break;
    }
  }
  return best;
}

/** Distance the farthest vertex of a placed piece reaches outside the target shape. */
export function overhangOf(placed: Shape, target: Shape): number {
  const edges = [target.outer, ...target.holes];
  let worst = 0;
  for (const v of placed.outer) {
    if (pointInShape(v, target)) continue;
    const d = distanceToRings(v, edges);
    if (d > worst) worst = d;
  }
  return worst;
}

export const isOversize = (fit: FitScore): boolean =>
  (fit.coverage >= OVERSIZE_COVERAGE && fit.score < PERFECT_FIT) || (fit.overhang ?? 0) > MAX_OVERHANG;

/** Grade of a placement; null for no match and for an oversize piece that still needs trimming. */
export const placementGrade = (fit: FitScore): FitGrade | null =>
  isOversize(fit) ? null : gradeFit(fit.score);

/**
 * Best placement of the piece on one target over the target's allowed rotations. A quick fit
 * (used for the live preview while the finger is still moving) refines the position more coarsely.
 */
export function fitPieceToTarget(
  piece: Shape,
  target: FitTarget,
  pieceArea = shapeArea(piece),
  quick = false,
): Placement | null {
  const areaRatio = Math.min(pieceArea, target.area) / Math.max(pieceArea, target.area);
  if (areaRatio < NEAR_MISS_FIT) return null;
  const pieceBounds = shapeBounds(piece);
  let best: Placement | null = null;
  for (const turns of target.rotations) {
    if (!dimensionsCompatible(pieceBounds, target.bounds, turns)) continue;
    const rotated = rotateShapeQuarter(piece, turns);
    let top: Candidate | null = null;
    for (const offset of candidateOffsets(rotated, target)) {
      const fit = scorePlacement(pieceArea, translateShape(rotated, offset), target);
      if (!top || fit.score > top.fit.score) top = { offset, fit };
    }
    if (!top || top.fit.score < NEAR_MISS_FIT - 0.15) continue;
    if (top.fit.score < 1 - 1e-9)
      top = refine(pieceArea, rotated, target, top, quick ? QUICK_REFINE_STEPS : REFINE_STEPS);
    if (!best || top.fit.score > best.score) {
      best = { targetId: target.id, turns, offset: top.offset, ...top.fit };
    }
    if (best.score >= 1 - 1e-9) break;
  }
  if (best)
    best = { ...best, overhang: overhangOf(placeShape(piece, best.turns, best.offset), target.shape) };
  return best;
}

const shapeKeys = new WeakMap<FitTarget, string>();

/** Same outline (wherever it sits) and same allowed turns: such targets always score alike. */
function targetKey(target: FitTarget): string {
  let key = shapeKeys.get(target);
  if (key === undefined) {
    const { minX, minY } = target.bounds;
    const ring = (r: readonly Vec2[]): string =>
      r.map((p) => `${(p.x - minX).toFixed(4)},${(p.y - minY).toFixed(4)}`).join(';');
    key = `${target.rotations.join('')}|${ring(target.shape.outer)}|${target.shape.holes.map(ring).join('|')}`;
    shapeKeys.set(target, key);
  }
  return key;
}

/**
 * Finds the best target for the piece; ties prefer the target listed first. Gaps with the same
 * outline are measured once, which matters in big rooms full of identical gaps.
 */
export function findBestPlacement(
  piece: Shape,
  targets: readonly FitTarget[],
  quick = false,
): Placement | null {
  const pieceArea = shapeArea(piece);
  let best: Placement | null = null;
  const seen = new Set<string>();
  for (const target of targets) {
    const key = targetKey(target);
    if (seen.has(key)) continue;
    seen.add(key);
    const placement = fitPieceToTarget(piece, target, pieceArea, quick);
    if (placement && (!best || placement.score > best.score + 1e-9)) best = placement;
  }
  return best;
}

export const placedShape = (piece: Shape, placement: Placement): Shape =>
  placeShape(piece, placement.turns, placement.offset);
