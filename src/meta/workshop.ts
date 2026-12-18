import { campaignParams, CAMPAIGN_LENGTH } from '../levels/campaign';
import type { LevelParams } from '../levels/generator';
import type { LevelResult } from '../game/scoring';
import { hashString } from './calendar';
import type { SaveData } from './save';

/**
 * Workshop: an endless run of freshly generated rooms. Every room with two or more stars keeps the
 * streak alive and multiplies the score; a one-star room ends the run gently with a summary.
 */

/** The workshop opens once the first two houses are done. */
export const WORKSHOP_UNLOCK_LEVEL = 12;
/** Every fifth room is a breather. */
const BREATHER_EVERY = 5;
const ROUND_STEP = 4;
const STREAK_BONUS = 0.2;
const STREAK_BONUS_CAP = 10;
const POINT_VALUE = 10;
const STAR_VALUE = 20;
export const STREAK_MIN_STARS = 2;

export const workshopOpen = (data: Pick<SaveData, 'unlocked'>): boolean =>
  data.unlocked >= WORKSHOP_UNLOCK_LEVEL;

export interface WorkshopRun {
  readonly seed: number;
  /** Rooms finished in this run. */
  readonly round: number;
  readonly streak: number;
  readonly score: number;
}

export const newRun = (seed: number): WorkshopRun => ({ seed: seed >>> 0, round: 0, streak: 0, score: 0 });

/** Campaign level whose rules the next room borrows: harder as the run goes on, never beyond progress. */
export function sourceLevel(run: WorkshopRun, unlocked: number): number {
  const top = Math.max(0, Math.min(unlocked, CAMPAIGN_LENGTH - 1));
  const jitter = hashString(`${run.seed}:${run.round}`) % ROUND_STEP;
  if ((run.round + 1) % BREATHER_EVERY === 0) return Math.min(top, jitter * 2);
  const start = Math.floor(top * 0.4);
  return Math.min(top, start + run.round * ROUND_STEP + jitter);
}

/** Generator parameters for the next room of a run. */
export function workshopParams(run: WorkshopRun, unlocked: number): LevelParams {
  const base = campaignParams(sourceLevel(run, unlocked));
  return {
    ...base,
    id: `w${run.seed.toString(36)}-${run.round + 1}`,
    index: run.round,
    seed: hashString(`workshop:${run.seed}:${run.round}`),
    introduces: null,
    breather: (run.round + 1) % BREATHER_EVERY === 0,
  };
}

export const roomScore = (result: Pick<LevelResult, 'points' | 'stars'>, streak: number): number =>
  Math.round(
    (result.points * POINT_VALUE + result.stars * STAR_VALUE) *
      (1 + STREAK_BONUS * Math.min(streak, STREAK_BONUS_CAP)),
  );

export interface RunStep {
  readonly run: WorkshopRun;
  readonly gained: number;
  /** False when the room ended the run. */
  readonly continues: boolean;
}

export function advanceRun(run: WorkshopRun, result: Pick<LevelResult, 'points' | 'stars'>): RunStep {
  const continues = result.stars >= STREAK_MIN_STARS;
  const gained = roomScore(result, run.streak);
  return {
    gained,
    continues,
    run: {
      seed: run.seed,
      round: run.round + 1,
      streak: continues ? run.streak + 1 : run.streak,
      score: run.score + gained,
    },
  };
}
