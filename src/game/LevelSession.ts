import { GeometryError } from '../geometry/boolean';
import type { CutOutcome } from '../geometry/cut';
import { cutShape } from '../geometry/cut';
import type { FitTarget, Placement } from '../geometry/fit';
import {
  GOOD_FIT,
  findBestPlacement,
  gradeFit,
  isOversize,
  makeFitTarget,
  placementGrade,
} from '../geometry/fit';
import type { InterpretedCut } from '../geometry/gestures/types';
import type { Shape } from '../geometry/shape';
import { shapeArea, shapeBounds } from '../geometry/shape';
import type { AssistSettings } from '../geometry/snap';
import { ASSIST_PRESETS } from '../geometry/snap';
import type { Vec2 } from '../geometry/vec';
import { distance } from '../geometry/vec';
import type { LevelDef, Material, SlabDef, SlotDef, Thickness, ToolId } from '../levels/types';
import type { MagnetSlot } from './magnet';
import { arcMagnetFor } from './magnet';
import type { PlacedGrade, PlacementRecord, SessionStats } from './scoring';
import type { GestureContext } from './tools';
import { TOOLS, holeRadiiOf, interpretGesture } from './tools';

/** Pieces on the workbench at once, including offcuts. */
export const BENCH_CAPACITY = 4;
const REWARD_CUTS = 2;

export interface PieceState {
  readonly id: string;
  readonly slabId: string;
  readonly shape: Shape;
  readonly area: number;
  readonly material: Material;
  readonly thickness: Thickness;
  readonly patterned: boolean;
  /** True until the first cut; raw slabs show a full ruler and price their waste differently. */
  readonly raw: boolean;
}

export interface SlotFill {
  readonly pieceId: string;
  readonly grade: PlacedGrade;
  readonly placement: Placement;
  readonly shape: Shape;
}

export type CutRejection = 'glass' | 'noCuts' | 'invalid' | 'unknownPiece' | 'toolCannot';

export type SessionEvent =
  | { readonly type: 'slabArrived'; readonly piece: PieceState }
  | {
      readonly type: 'cut';
      readonly sourceId: string;
      readonly pieces: readonly PieceState[];
      readonly dust: readonly Shape[];
      readonly cut: InterpretedCut;
      readonly cutsLeft: number;
    }
  | {
      readonly type: 'placed';
      readonly piece: PieceState;
      readonly slot: SlotDef;
      readonly grade: PlacedGrade;
      readonly placement: Placement;
      readonly combo: number;
    }
  | {
      readonly type: 'nearMiss';
      readonly piece: PieceState;
      readonly slot: SlotDef;
      readonly placement: Placement;
    }
  | { readonly type: 'blocked'; readonly piece: PieceState; readonly slot: SlotDef }
  | {
      readonly type: 'scrapped';
      readonly piece: PieceState;
      readonly reason: 'player' | 'useless' | 'unneeded';
    }
  | { readonly type: 'completed' }
  | { readonly type: 'outOfMaterial' };

export type CutResult =
  | { readonly ok: true; readonly events: SessionEvent[] }
  | { readonly ok: false; readonly reason: CutRejection };

export interface SessionOptions {
  readonly assist?: AssistSettings;
}

interface SlabRuntime {
  readonly def: SlabDef;
  cutsLeft: number;
  consumed: boolean;
}

interface State {
  bench: PieceState[];
  queue: SlabDef[];
  slabs: Map<string, SlabRuntime>;
  fills: Map<string, SlotFill>;
  placements: PlacementRecord[];
  cuts: number;
  placedArea: number;
  combo: number;
  nextPieceId: number;
  lastScrapped: PieceState | null;
  blockedSlotId: string | null;
  spareCount: number;
}

/** Relative distance from a circle within which a slot vertex counts as lying on its arc. */
const ON_CIRCLE_TOLERANCE = 1e-3;
const MIN_ARC_VERTICES = 3;

/** Cuts that make the clipper fail on degenerate input are treated like cuts that miss. */
function safeCut(shape: Shape, cut: InterpretedCut): CutOutcome | null {
  try {
    return cutShape(shape, cut.path);
  } catch (error: unknown) {
    if (error instanceof GeometryError) return null;
    throw error;
  }
}

function cloneState(s: State): State {
  const slabs = new Map<string, SlabRuntime>();
  for (const [id, r] of s.slabs) slabs.set(id, { ...r });
  return {
    ...s,
    bench: [...s.bench],
    queue: [...s.queue],
    slabs,
    fills: new Map(s.fills),
    placements: [...s.placements],
  };
}

/**
 * Rules of one level, free of rendering and timing. The view layer feeds it gestures and plays
 * back the events it returns; the solver drives the same object to prove a level can be won.
 */
export class LevelSession {
  readonly level: LevelDef;
  /** Snapping strength; the player can change it mid-level from the toolbar. */
  assist: AssistSettings;
  private readonly targets: Map<string, FitTarget>;
  private readonly magnetSlots: Map<string, MagnetSlot>;
  private readonly holeRadii: number[];
  private state: State;

  constructor(level: LevelDef, options: SessionOptions = {}, shared?: LevelSession) {
    this.level = level;
    this.assist = options.assist ?? ASSIST_PRESETS.normal;
    if (shared) {
      this.targets = shared.targets;
      this.magnetSlots = shared.magnetSlots;
      this.holeRadii = shared.holeRadii;
      this.state = cloneState(shared.state);
      return;
    }
    this.targets = new Map(level.slots.map((s) => [s.id, makeFitTarget(s.id, s.shape, s.rotations)]));
    this.magnetSlots = new Map(
      level.slots.map((s) => [
        s.id,
        {
          bounds: shapeBounds(s.shape),
          rotations: s.rotations,
          circles: level.room.circles.filter(
            (c) =>
              s.shape.outer.filter(
                (p) => Math.abs(distance(p, c.center) - c.radius) < c.radius * ON_CIRCLE_TOLERANCE,
              ).length >= MIN_ARC_VERTICES,
          ),
        },
      ]),
    );
    this.holeRadii = holeRadiiOf(level.room.obstacles.flatMap((o) => (o.circle ? [o.circle] : [])));
    this.state = {
      bench: [],
      queue: [...level.slabs],
      slabs: new Map(level.slabs.map((d) => [d.id, { def: d, cutsLeft: d.cutBudget, consumed: false }])),
      fills: new Map(),
      placements: [],
      cuts: 0,
      placedArea: 0,
      combo: 0,
      nextPieceId: 1,
      lastScrapped: null,
      blockedSlotId: null,
      spareCount: 0,
    };
  }

  clone(): LevelSession {
    return new LevelSession(this.level, { assist: this.assist }, this);
  }

  /** Brings the first slabs onto the bench; call once when the level starts. */
  start(): SessionEvent[] {
    return this.refill();
  }

  get bench(): readonly PieceState[] {
    return this.state.bench;
  }

  get queueCount(): number {
    return this.state.queue.length;
  }

  get openSlots(): SlotDef[] {
    return this.level.slots.filter((s) => !this.state.fills.has(s.id));
  }

  get fills(): ReadonlyMap<string, SlotFill> {
    return this.state.fills;
  }

  get complete(): boolean {
    return this.state.fills.size === this.level.slots.length;
  }

  get blockedSlotId(): string | null {
    return this.state.blockedSlotId;
  }

  get combo(): number {
    return this.state.combo;
  }

  piece(id: string): PieceState | undefined {
    return this.state.bench.find((p) => p.id === id);
  }

  cutsLeft(pieceId: string): number {
    const piece = this.piece(pieceId);
    return piece ? (this.state.slabs.get(piece.slabId)?.cutsLeft ?? 0) : 0;
  }

  slabCutsUsed(): Record<string, number> {
    const used: Record<string, number> = {};
    for (const [id, r] of this.state.slabs) used[id] = r.def.cutBudget - r.cutsLeft;
    return used;
  }

  canCut(pieceId: string, tool: ToolId = 'glassCutter'): CutRejection | null {
    const piece = this.piece(pieceId);
    if (!piece) return 'unknownPiece';
    if (piece.material === 'glass') return 'glass';
    if (!this.level.tools.includes(tool)) return 'toolCannot';
    return this.cutsLeft(pieceId) > 0 ? null : 'noCuts';
  }

  gestureContext(pieceId: string): GestureContext {
    const piece = this.piece(pieceId);
    const slots = piece ? this.compatibleOpenSlots(piece).map((s) => this.magnetSlots.get(s.id)) : [];
    return {
      assist: this.assist,
      arcMagnet: piece
        ? arcMagnetFor(
            piece.shape,
            slots.filter((s): s is MagnetSlot => s !== undefined),
          )
        : { circles: [], radii: [] },
      holeRadii: this.holeRadii,
    };
  }

  /** Turns raw finger samples (piece frame) into a clean cut for the given tool, without cutting. */
  interpret(pieceId: string, tool: ToolId, samples: readonly Vec2[]): InterpretedCut | null {
    const piece = this.piece(pieceId);
    if (!piece) return null;
    const cut = interpretGesture(tool, piece.shape, samples, this.gestureContext(pieceId));
    return cut && TOOLS[tool].kinds.includes(cut.kind) ? cut : null;
  }

  /** What a cut would produce and where each part would go, without changing anything. */
  previewCut(
    pieceId: string,
    cut: InterpretedCut,
    quick = false,
  ): { shapes: Shape[]; placements: (Placement | null)[] } | null {
    const piece = this.piece(pieceId);
    if (!piece) return null;
    const outcome = safeCut(piece.shape, cut);
    if (!outcome) return null;
    const targets = this.targetsFor(piece);
    return {
      shapes: outcome.pieces,
      placements: outcome.pieces.map((shape) => findBestPlacement(shape, targets, quick)),
    };
  }

  cut(pieceId: string, cut: InterpretedCut, tool: ToolId = 'glassCutter'): CutResult {
    const rejection = this.canCut(pieceId, tool);
    if (rejection) return { ok: false, reason: rejection };
    if (!TOOLS[tool].kinds.includes(cut.kind)) return { ok: false, reason: 'toolCannot' };
    const source = this.piece(pieceId);
    if (!source) return { ok: false, reason: 'unknownPiece' };
    const outcome = safeCut(source.shape, cut);
    if (!outcome) return { ok: false, reason: 'invalid' };

    const slab = this.state.slabs.get(source.slabId);
    if (!slab) return { ok: false, reason: 'unknownPiece' };
    slab.cutsLeft -= 1;
    slab.consumed = true;
    this.state.cuts += 1;
    const pieces = outcome.pieces
      .map((shape) => this.makePiece(source, shape))
      .sort((a, b) => b.area - a.area);
    const index = this.state.bench.findIndex((p) => p.id === pieceId);
    this.state.bench.splice(index, 1, ...pieces);

    const events: SessionEvent[] = [
      { type: 'cut', sourceId: pieceId, pieces, dust: outcome.dust, cut, cutsLeft: slab.cutsLeft },
    ];
    for (const piece of pieces) events.push(...this.tryAutoPlace(piece));
    events.push(...this.settle());
    return { ok: true, events };
  }

  /** Where a piece would go as it is, without placing it (for drag feedback). */
  previewPlace(pieceId: string): Placement | null {
    const piece = this.piece(pieceId);
    return piece ? findBestPlacement(piece.shape, this.targetsFor(piece)) : null;
  }

  /** Tries to place a piece as it is (used when the player taps a piece). */
  place(pieceId: string): SessionEvent[] {
    const piece = this.piece(pieceId);
    if (!piece) return [];
    const events = this.tryAutoPlace(piece);
    events.push(...this.settle());
    return events;
  }

  discard(pieceId: string): SessionEvent[] {
    const piece = this.piece(pieceId);
    if (!piece) return [];
    this.removeFromBench(pieceId);
    const slab = this.state.slabs.get(piece.slabId);
    if (slab) slab.consumed = true;
    this.state.lastScrapped = piece;
    return [{ type: 'scrapped', piece, reason: 'player' }, ...this.settle()];
  }

  /** Reward: brings back the last piece thrown away. */
  restoreLastScrapped(): SessionEvent[] {
    const piece = this.state.lastScrapped;
    if (!piece) return [];
    this.state.lastScrapped = null;
    this.state.bench.push(piece);
    return [{ type: 'slabArrived', piece }];
  }

  get canRestoreScrap(): boolean {
    return this.state.lastScrapped !== null;
  }

  /** Reward: extra cuts for the slab the piece came from. */
  addCuts(pieceId: string, count = REWARD_CUTS): boolean {
    const piece = this.piece(pieceId);
    const slab = piece ? this.state.slabs.get(piece.slabId) : undefined;
    if (!slab) return false;
    slab.cutsLeft += count;
    return true;
  }

  /** Reward: one more plain slab of the level's most common kind. */
  addSpareSlab(): SessionEvent[] {
    const template =
      this.level.slabs.find((s) => s.material === 'ceramic' && s.thickness === 'standard') ??
      this.level.slabs[0];
    if (!template) return [];
    this.state.spareCount += 1;
    const budget = Math.max(...this.level.slabs.map((s) => s.cutBudget), 1);
    const def: SlabDef = {
      ...template,
      id: `bonus-${this.state.spareCount}`,
      cutBudget: budget,
      spare: true,
    };
    this.state.slabs.set(def.id, { def, cutsLeft: def.cutBudget, consumed: false });
    this.state.queue.push(def);
    return this.settle();
  }

  setBlockedSlot(slotId: string | null): void {
    this.state.blockedSlotId = slotId;
  }

  /** True when no piece on the bench or in the queue can still make progress. */
  get outOfMaterial(): boolean {
    if (this.complete || this.state.queue.length > 0) return false;
    return !this.state.bench.some((p) => this.isUseful(p, true));
  }

  stats(): SessionStats {
    let consumedArea = 0;
    for (const r of this.state.slabs.values()) if (r.consumed) consumedArea += shapeArea(r.def.shape);
    return {
      placements: this.state.placements,
      cuts: this.state.cuts,
      consumedArea,
      placedArea: this.state.placedArea,
      slotCount: this.level.slots.length,
    };
  }

  /** Open slots that could ever take this piece (material and thickness match). */
  compatibleOpenSlots(piece: PieceState): SlotDef[] {
    return this.openSlots.filter((s) => s.material === piece.material && s.thickness === piece.thickness);
  }

  private targetsFor(piece: PieceState, includeBlocked = true): FitTarget[] {
    return this.compatibleOpenSlots(piece)
      .filter((s) => includeBlocked || s.id !== this.state.blockedSlotId)
      .map((s) => this.targets.get(s.id))
      .filter((t): t is FitTarget => t !== undefined);
  }

  private makePiece(source: PieceState, shape: Shape): PieceState {
    return { ...source, id: `p${this.state.nextPieceId++}`, shape, area: shapeArea(shape), raw: false };
  }

  private slotById(id: string): SlotDef | undefined {
    return this.level.slots.find((s) => s.id === id);
  }

  private tryAutoPlace(piece: PieceState): SessionEvent[] {
    if (!this.piece(piece.id)) return [];
    const placement = findBestPlacement(piece.shape, this.targetsFor(piece));
    // Still bigger than its gap: leave it on the bench for the next cut, without a near-miss show.
    if (!placement || isOversize(placement)) return [];
    const slot = this.slotById(placement.targetId);
    const grade = gradeFit(placement.score);
    if (!slot || !grade) return [];
    if (grade === 'miss') {
      this.state.combo = 0;
      return [{ type: 'nearMiss', piece, slot, placement }];
    }
    if (slot.id === this.state.blockedSlotId) return [{ type: 'blocked', piece, slot }];
    this.removeFromBench(piece.id);
    const slab = this.state.slabs.get(piece.slabId);
    if (slab) slab.consumed = true;
    this.state.fills.set(slot.id, {
      pieceId: piece.id,
      grade,
      placement,
      shape: piece.shape,
    });
    this.state.placements.push({ slotId: slot.id, grade, score: placement.score });
    this.state.placedArea += piece.area;
    this.state.combo = grade === 'perfect' ? this.state.combo + 1 : 0;
    return [{ type: 'placed', piece, slot, grade, placement, combo: this.state.combo }];
  }

  private removeFromBench(pieceId: string): void {
    this.state.bench = this.state.bench.filter((p) => p.id !== pieceId);
  }

  private minOpenArea(piece: PieceState): number {
    const areas = this.compatibleOpenSlots(piece).map((s) => this.targets.get(s.id)?.area ?? Infinity);
    return areas.length ? Math.min(...areas) : Infinity;
  }

  /** A piece is useful if it is big enough for some open slot and can still be cut or placed. */
  private isUseful(piece: PieceState, strict: boolean): boolean {
    const minArea = this.minOpenArea(piece);
    if (piece.area < minArea * GOOD_FIT) return false;
    if (!strict) return true;
    if (piece.material !== 'glass' && (this.state.slabs.get(piece.slabId)?.cutsLeft ?? 0) > 0) return true;
    const placement = findBestPlacement(piece.shape, this.targetsFor(piece));
    const grade = placement ? placementGrade(placement) : null;
    return grade === 'perfect' || grade === 'good';
  }

  private refill(): SessionEvent[] {
    const events: SessionEvent[] = [];
    while (this.state.bench.length < BENCH_CAPACITY && this.state.queue.length > 0) {
      const def = this.state.queue.shift();
      if (!def) break;
      const piece: PieceState = {
        id: `p${this.state.nextPieceId++}`,
        slabId: def.id,
        shape: def.shape,
        area: shapeArea(def.shape),
        material: def.material,
        thickness: def.thickness,
        patterned: def.patterned,
        raw: true,
      };
      this.state.bench.push(piece);
      events.push({ type: 'slabArrived', piece });
    }
    return events;
  }

  /** Clears pieces that can never be used, refills the bench and reports the end state. */
  private settle(): SessionEvent[] {
    const events: SessionEvent[] = [];
    if (!this.complete) {
      for (const piece of [...this.state.bench]) {
        if (piece.raw && this.compatibleOpenSlots(piece).length === 0) {
          this.removeFromBench(piece.id);
          events.push({ type: 'scrapped', piece, reason: 'unneeded' });
        } else if (!piece.raw && !this.isUseful(piece, false)) {
          this.removeFromBench(piece.id);
          events.push({ type: 'scrapped', piece, reason: 'useless' });
        }
      }
    }
    events.push(...this.refill());
    if (this.complete) events.push({ type: 'completed' });
    else if (this.outOfMaterial) events.push({ type: 'outOfMaterial' });
    return events;
  }
}
