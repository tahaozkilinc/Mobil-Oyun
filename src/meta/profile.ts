import type { SaveData } from './save';

export const NAME_MAX = 16;
const NAME_MIN = 2;
/** Points a level adds to the ranking at its best possible result. */
export const LEVEL_POINTS = 1000;

/**
 * A name fit for a public board: letters (Turkish included), digits, spaces and a few marks,
 * single spaces, trimmed, at most NAME_MAX characters. Returns '' when too little is left.
 */
export function cleanName(raw: string): string {
  const kept = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  return [...kept].length >= NAME_MIN ? kept : '';
}

export interface PlayerStats {
  /** Ranking points: every level's best result, up to LEVEL_POINTS each. */
  readonly score: number;
  readonly stars: number;
  readonly levels: number;
}

export function playerStats(data: Pick<SaveData, 'levels'>): PlayerStats {
  let score = 0;
  let stars = 0;
  let levels = 0;
  for (const record of Object.values(data.levels)) {
    score += Math.round(Math.max(0, Math.min(1, record.best)) * LEVEL_POINTS);
    stars += record.stars;
    levels += 1;
  }
  return { score, stars, levels };
}

export const hasProfileName = (data: Pick<SaveData, 'workshop'>): boolean =>
  cleanName(data.workshop.playerName) !== '';
