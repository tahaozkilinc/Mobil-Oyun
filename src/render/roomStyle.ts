import type { LevelDef, RoomKind } from '../levels/types';
import type { PatternId } from '../meta/patterns';
import { DIRECTIONAL_PATTERNS } from '../meta/patterns';

/** Floor patterns customers pick for each kind of room; the level seed chooses among them. */
const ROOM_PATTERNS: Readonly<Record<RoomKind, readonly PatternId[]>> = {
  bathroom: ['plain', 'hexagon', 'cobalt', 'scandi'],
  kitchen: ['checker', 'terrazzo', 'plain'],
  balcony: ['terrazzo', 'iznikStar', 'plain'],
  hallway: ['checker', 'artDeco', 'scandi'],
  livingRoom: ['scandi', 'terrazzo', 'hexagon'],
  pantry: ['plain', 'checker'],
  laundry: ['hexagon', 'plain'],
  terrace: ['terrazzo', 'iznikStar'],
  hamam: ['seljukStar', 'iznikStar', 'plain'],
  courtyard: ['iznikStar', 'seljukStar', 'terrazzo'],
  cafe: ['artDeco', 'checker', 'hexagon'],
  poolside: ['cobalt', 'hexagon', 'iznikStar'],
  shop: ['scandi', 'checker', 'terrazzo'],
  garden: ['terrazzo', 'iznikStar'],
};

/**
 * The customer's floor pattern. Levels with the pattern mechanic use a directional design so the
 * player can see which way up each tile must go.
 */
export function floorPatternFor(level: Pick<LevelDef, 'roomKind' | 'seed' | 'mechanics'>): PatternId {
  const pool = level.mechanics.includes('pattern') ? DIRECTIONAL_PATTERNS : ROOM_PATTERNS[level.roomKind];
  return pool[Math.abs(level.seed) % pool.length];
}
