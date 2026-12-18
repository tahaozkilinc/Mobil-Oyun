import { shapeArea } from '../geometry/shape';
import type { DifficultyReport, LevelPar, Mechanic, SlotDef } from './types';
import { toolRank } from './types';

const CUT_WEIGHT = 1;
const VARIETY_WEIGHT = 0.5;
const PRECISION_WEIGHT = 0.35;
const TOOL_WEIGHT = 1.2;
const MECHANIC_WEIGHT = 1;
const TIGHT_BUDGET_WEIGHT = 1;

const SECONDS_BASE = 6;
const SECONDS_PER_CUT = 4.5;
const SECONDS_PER_SLOT = 2.5;
const SECONDS_PER_TOOL_RANK = 2;

function shapeSignature(slot: SlotDef): string {
  return `${shapeArea(slot.shape).toFixed(2)}:${slot.shape.outer.length}:${slot.shape.holes.length}`;
}

export function measureDifficulty(
  slots: readonly SlotDef[],
  par: LevelPar,
  mechanics: readonly Mechanic[],
  tightBudget: boolean,
): DifficultyReport {
  const shapeVariety = new Set(slots.map(shapeSignature)).size;
  const minSlotArea = Math.min(...slots.map((s) => shapeArea(s.shape)));
  const rank = Math.max(0, ...slots.map((s) => toolRank(s.tool)));
  const score =
    par.cuts * CUT_WEIGHT +
    shapeVariety * VARIETY_WEIGHT +
    (1 / minSlotArea) * PRECISION_WEIGHT +
    rank * TOOL_WEIGHT +
    mechanics.length * MECHANIC_WEIGHT +
    (tightBudget ? TIGHT_BUDGET_WEIGHT : 0);
  const estimatedSeconds =
    SECONDS_BASE +
    par.cuts * SECONDS_PER_CUT +
    slots.length * SECONDS_PER_SLOT +
    rank * SECONDS_PER_TOOL_RANK;
  return {
    requiredCuts: par.cuts,
    shapeVariety,
    minSlotArea: Math.round(minSlotArea * 1000) / 1000,
    toolRank: rank,
    mechanicCount: mechanics.length,
    score: Math.round(score * 10) / 10,
    estimatedSeconds: Math.round(estimatedSeconds),
  };
}
