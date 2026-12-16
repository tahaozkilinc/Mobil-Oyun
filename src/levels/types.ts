import type { Bounds } from '../geometry/bounds';
import type { Circle } from '../geometry/circle';
import type { Shape } from '../geometry/shape';
import type { QuarterTurns, Vec2 } from '../geometry/vec';

export type ToolId = 'glassCutter' | 'wetSaw' | 'grinder' | 'laser';

export const TOOL_ORDER: readonly ToolId[] = ['glassCutter', 'wetSaw', 'grinder', 'laser'];

export const toolRank = (tool: ToolId): number => TOOL_ORDER.indexOf(tool);

export type Material = 'ceramic' | 'glass';

export type Thickness = 'standard' | 'thick';

export type Archetype =
  'rect' | 'lshape' | 'beams' | 'columns' | 'slanted' | 'pool' | 'hamam' | 'pipes' | 'courtyard';

export type Mechanic = 'cutLimit' | 'pattern' | 'thickness' | 'broken' | 'glass' | 'cat';

/**
 * How the floor is laid. 'square' is one tile per grid cell; 'diagonal' splits every cell into two
 * triangles; 'octagon' chamfers the corners and sets a small diamond where four tiles meet;
 * 'cabochon' rounds the corners away around a little disc (grinder work).
 */
export type Tiling = 'square' | 'diagonal' | 'octagon' | 'cabochon';

export const TILINGS: readonly Tiling[] = ['square', 'diagonal', 'octagon', 'cabochon'];

export const isTiling = (value: unknown): value is Tiling => TILINGS.includes(value as Tiling);

export type RoomKind =
  | 'bathroom'
  | 'kitchen'
  | 'balcony'
  | 'hallway'
  | 'livingRoom'
  | 'pantry'
  | 'laundry'
  | 'terrace'
  | 'hamam'
  | 'courtyard'
  | 'cafe'
  | 'poolside'
  | 'shop'
  | 'garden';

/** 'beam' is a structural column built into a wall or a corner: the tiles next to it need notches. */
export type ObstacleKind = 'column' | 'beam' | 'pool' | 'pipe' | 'drain' | 'stone' | 'box' | 'fountain';

export interface ObstacleDef {
  readonly kind: ObstacleKind;
  readonly shape: Shape;
  readonly circle?: Circle;
}

export interface RoomGeometry {
  /** Floor area that receives tiles; obstacles are holes in it. */
  readonly floor: readonly Shape[];
  /** Outer outline without obstacle holes, used for walls. */
  readonly outline: Shape;
  readonly obstacles: readonly ObstacleDef[];
  /** Circles whose arcs bound tiles; drives the arc magnet and the solver. */
  readonly circles: readonly Circle[];
  /** Grid origin of the tile layout; cells are unit squares from here. */
  readonly gridOrigin: Vec2;
  readonly bounds: Bounds;
}

/** One cell-sized gap the player must fill with a single piece. */
export interface SlotDef {
  readonly id: string;
  readonly shape: Shape;
  readonly cellOrigin: Vec2;
  readonly material: Material;
  readonly thickness: Thickness;
  readonly rotations: readonly QuarterTurns[];
  readonly tool: ToolId;
}

export interface TileDef {
  readonly shape: Shape;
  readonly cellOrigin: Vec2;
  /** Decorative inset (the diamond or disc between octagon and cabochon tiles), never a gap. */
  readonly accent?: boolean;
}

export interface SlabDef {
  readonly id: string;
  /** Plate outline in its own frame; ruler ticks are measured from this frame's origin. */
  readonly shape: Shape;
  readonly material: Material;
  readonly thickness: Thickness;
  readonly patterned: boolean;
  readonly cutBudget: number;
  readonly spare: boolean;
}

export interface DifficultyReport {
  readonly requiredCuts: number;
  readonly shapeVariety: number;
  readonly minSlotArea: number;
  readonly toolRank: number;
  readonly mechanicCount: number;
  readonly score: number;
  readonly estimatedSeconds: number;
}

export interface LevelPar {
  readonly cuts: number;
  /** Waste share of the solver's solution, 0..1. */
  readonly waste: number;
}

export interface LevelDef {
  readonly id: string;
  readonly index: number;
  readonly seed: number;
  readonly archetype: Archetype;
  readonly roomKind: RoomKind;
  readonly room: RoomGeometry;
  readonly tiles: readonly TileDef[];
  readonly slots: readonly SlotDef[];
  readonly slabs: readonly SlabDef[];
  readonly tools: readonly ToolId[];
  readonly mechanics: readonly Mechanic[];
  readonly par: LevelPar;
  readonly difficulty: DifficultyReport;
  /** Floor layout; absent means 'square'. */
  readonly tiling?: Tiling;
  /** Mechanic introduced by this level, if any; the UI shows a short tutorial card. */
  readonly introduces: Mechanic | ToolId | Tiling | null;
  readonly breather: boolean;
}
