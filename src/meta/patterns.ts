export type PatternId =
  | 'plain'
  | 'cobalt'
  | 'checker'
  | 'iznikTulip'
  | 'iznikStar'
  | 'seljukStar'
  | 'kilim'
  | 'triangles'
  | 'artDeco'
  | 'scandi'
  | 'terrazzo'
  | 'hexagon';

export type PatternPack = 'starter' | 'anatolia' | 'modern';

export interface PatternDef {
  readonly id: PatternId;
  /** Coins to unlock in the collection; 0 means owned from the start. */
  readonly price: number;
  readonly pack: PatternPack;
  /** Visual style family, shown as a tag in the collection. */
  readonly family: 'classic' | 'iznik' | 'seljuk' | 'kilim' | 'geometric' | 'artDeco' | 'scandi';
}

export const PATTERNS: readonly PatternDef[] = [
  { id: 'plain', price: 0, pack: 'starter', family: 'classic' },
  { id: 'cobalt', price: 0, pack: 'starter', family: 'classic' },
  { id: 'checker', price: 150, pack: 'starter', family: 'geometric' },
  { id: 'iznikTulip', price: 400, pack: 'anatolia', family: 'iznik' },
  { id: 'iznikStar', price: 450, pack: 'anatolia', family: 'iznik' },
  { id: 'seljukStar', price: 500, pack: 'anatolia', family: 'seljuk' },
  { id: 'kilim', price: 350, pack: 'anatolia', family: 'kilim' },
  { id: 'triangles', price: 250, pack: 'modern', family: 'geometric' },
  { id: 'artDeco', price: 550, pack: 'modern', family: 'artDeco' },
  { id: 'scandi', price: 300, pack: 'modern', family: 'scandi' },
  { id: 'terrazzo', price: 300, pack: 'modern', family: 'geometric' },
  { id: 'hexagon', price: 350, pack: 'modern', family: 'geometric' },
];

export const DEFAULT_PATTERN: PatternId = 'plain';

/** Pattern used for the orientation-locked tiles of pattern levels when the player's pick is symmetric. */
export const DIRECTIONAL_FALLBACK: PatternId = 'iznikTulip';

export const DIRECTIONAL_PATTERNS: readonly PatternId[] = ['iznikTulip', 'kilim', 'triangles', 'artDeco'];

export const patternById = (id: PatternId): PatternDef => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0];

export const isPatternId = (value: unknown): value is PatternId => PATTERNS.some((p) => p.id === value);
