import { dayKey } from './calendar';
import type { SaveData } from './save';

/**
 * Daily login gift. Seven gifts in a row, then the cycle repeats. Missing a day never resets the
 * cycle: the next visit simply hands over the next gift.
 */

export interface DailyGift {
  readonly coins: number;
  readonly hints: number;
}

export const DAILY_GIFTS: readonly DailyGift[] = [
  { coins: 20, hints: 0 },
  { coins: 30, hints: 0 },
  { coins: 40, hints: 1 },
  { coins: 50, hints: 0 },
  { coins: 60, hints: 0 },
  { coins: 80, hints: 1 },
  { coins: 150, hints: 2 },
];

export interface DailyStatus {
  /** True when today's gift has not been taken yet. */
  readonly available: boolean;
  /** Position in the seven-day cycle of the gift that is next (or was just taken today). */
  readonly slot: number;
  readonly gift: DailyGift;
}

export function dailyStatus(data: Pick<SaveData, 'daily'>, now: Date): DailyStatus {
  const available = data.daily.lastClaim !== dayKey(now);
  const claimed = data.daily.day;
  const slot = (available ? claimed : Math.max(0, claimed - 1)) % DAILY_GIFTS.length;
  return { available, slot, gift: DAILY_GIFTS[slot] };
}

/** Hands over today's gift. Returns null when it was already taken today. */
export function claimDaily(data: SaveData, now: Date): DailyGift | null {
  const status = dailyStatus(data, now);
  if (!status.available) return null;
  data.coins += status.gift.coins;
  data.hints += status.gift.hints;
  data.daily.lastClaim = dayKey(now);
  data.daily.day += 1;
  return status.gift;
}
