import type { FitGrade } from '../geometry/fit';
import type { LevelPar } from '../levels/types';

export type PlacedGrade = Exclude<FitGrade, 'miss'>;

export const GRADE_POINTS: Readonly<Record<PlacedGrade, number>> = { perfect: 3, good: 2 };

const QUALITY_WEIGHT = 0.5;
const CUT_WEIGHT = 0.25;
const WASTE_WEIGHT = 0.25;
/** Waste above par by this share scores zero for the waste part. */
const WASTE_TOLERANCE = 0.35;
const THREE_STAR_SCORE = 0.85;
const TWO_STAR_SCORE = 0.6;
const COINS_BASE = 20;
const COINS_PER_STAR = 10;
const COINS_PER_PERFECT = 2;

export interface PlacementRecord {
  readonly slotId: string;
  readonly grade: PlacedGrade;
  readonly score: number;
}

export interface SessionStats {
  readonly placements: readonly PlacementRecord[];
  readonly cuts: number;
  /** Area of every slab that was cut, placed or thrown away. */
  readonly consumedArea: number;
  readonly placedArea: number;
  readonly slotCount: number;
}

export type StarCount = 1 | 2 | 3;

export interface LevelResult {
  readonly stars: StarCount;
  readonly points: number;
  readonly perfectCount: number;
  readonly perfectRatio: number;
  readonly cuts: number;
  readonly parCuts: number;
  readonly waste: number;
  readonly parWaste: number;
  readonly composite: number;
  readonly coins: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const wasteOf = (stats: SessionStats): number =>
  stats.consumedArea > 0 ? clamp01((stats.consumedArea - stats.placedArea) / stats.consumedArea) : 0;

export function computeResult(stats: SessionStats, par: LevelPar): LevelResult {
  const points = stats.placements.reduce((sum, p) => sum + GRADE_POINTS[p.grade], 0);
  const perfectCount = stats.placements.filter((p) => p.grade === 'perfect').length;
  const maxPoints = Math.max(1, stats.slotCount * GRADE_POINTS.perfect);
  const quality = clamp01(points / maxPoints);
  const cutScore = stats.cuts <= par.cuts ? 1 : clamp01(par.cuts / stats.cuts);
  const waste = wasteOf(stats);
  const wasteScore = clamp01(1 - Math.max(0, waste - par.waste) / WASTE_TOLERANCE);
  const composite = QUALITY_WEIGHT * quality + CUT_WEIGHT * cutScore + WASTE_WEIGHT * wasteScore;
  const stars: StarCount = composite >= THREE_STAR_SCORE ? 3 : composite >= TWO_STAR_SCORE ? 2 : 1;
  return {
    stars,
    points,
    perfectCount,
    perfectRatio: stats.slotCount > 0 ? perfectCount / stats.slotCount : 0,
    cuts: stats.cuts,
    parCuts: par.cuts,
    waste,
    parWaste: par.waste,
    composite,
    coins: COINS_BASE + COINS_PER_STAR * stars + COINS_PER_PERFECT * perfectCount,
  };
}
