import type { RoomKind } from '../levels/types';
import type { ProductId } from '../services/purchases';
import type { PatternId, PatternPack } from './patterns';
import { DEFAULT_PATTERN, PATTERNS, patternById } from './patterns';
import type { SaveData } from './save';

/**
 * Pattern collection and the player's own little home. Patterns are bought with coins earned in
 * play; the optional paid packs unlock a fixed, listed set of patterns (never random).
 */

export const PACK_PRODUCT: Readonly<Record<PatternPack, ProductId | null>> = {
  starter: null,
  anatolia: 'packAnatolia',
  modern: 'packModern',
};

/** My Home opens once the first customer's house is finished (levels 1-6). */
export const MY_HOME_UNLOCK_LEVEL = 6;

export const myHomeOpen = (data: Pick<SaveData, 'unlocked'>): boolean =>
  data.unlocked >= MY_HOME_UNLOCK_LEVEL;

export const STARTER_PACK = { coins: 500, hints: 5, pattern: 'kilim' as PatternId } as const;

export interface HomeRoom {
  readonly kind: RoomKind;
  /** Campaign level whose floor plan the home room borrows. */
  readonly level: number;
}

export const HOME_ROOMS: readonly HomeRoom[] = [
  { kind: 'bathroom', level: 0 },
  { kind: 'kitchen', level: 1 },
  { kind: 'balcony', level: 3 },
  { kind: 'livingRoom', level: 5 },
];

export function ownsPattern(data: Pick<SaveData, 'patterns' | 'purchases'>, id: PatternId): boolean {
  const def = patternById(id);
  if (def.price === 0 || data.patterns.includes(id)) return true;
  const product = PACK_PRODUCT[def.pack];
  return product !== null && data.purchases.packs.includes(product);
}

export const ownedCount = (data: Pick<SaveData, 'patterns' | 'purchases'>): number =>
  PATTERNS.filter((p) => ownsPattern(data, p.id)).length;

export type BuyOutcome = 'bought' | 'owned' | 'poor';

export function buyPattern(data: SaveData, id: PatternId): BuyOutcome {
  if (ownsPattern(data, id)) return 'owned';
  const price = patternById(id).price;
  if (data.coins < price) return 'poor';
  data.coins -= price;
  data.patterns.push(id);
  return 'bought';
}

export function homePattern(data: Pick<SaveData, 'home'>, room: RoomKind): PatternId {
  return data.home[room] ?? DEFAULT_PATTERN;
}

/** Grants what a store product contains. Idempotent for everything except the one-off starter pack. */
export function grantProduct(data: SaveData, id: ProductId): void {
  switch (id) {
    case 'removeAds':
      data.purchases.removeAds = true;
      break;
    case 'starterPack':
      if (data.purchases.starterPack) return;
      data.purchases.starterPack = true;
      data.coins += STARTER_PACK.coins;
      data.hints += STARTER_PACK.hints;
      if (!data.patterns.includes(STARTER_PACK.pattern)) data.patterns.push(STARTER_PACK.pattern);
      break;
    case 'packAnatolia':
    case 'packModern':
      if (!data.purchases.packs.includes(id)) data.purchases.packs.push(id);
      break;
  }
}
