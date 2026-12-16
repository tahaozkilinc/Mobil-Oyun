import { intersectionArea } from '../geometry/boolean';
import { boundsCorners } from '../geometry/bounds';
import type { Circle } from '../geometry/circle';
import type { InterpretedCut } from '../geometry/gestures/types';
import type { Shape } from '../geometry/shape';
import { mapShape, rotateShapeQuarter, shapeArea, shapeBounds } from '../geometry/shape';
import type { QuarterTurns, Vec2 } from '../geometry/vec';
import { add, distance, fromAngle, lerp, normalize, scale, sub } from '../geometry/vec';
import type { PieceState, SessionEvent } from '../game/LevelSession';
import { LevelSession } from '../game/LevelSession';
import { roomToPiece } from '../game/magnet';
import { wasteOf } from '../game/scoring';
import type { CutItem } from './cutPlan';
import { itemTool, planCuts } from './cutPlan';
import type { LevelDef, SlotDef, ToolId } from './types';

const DEFAULT_MAX_NODES = 260;
const MAX_BRANCH = 3;
const CONTAIN_EPSILON = 1e-6;
const STROKE_OVERSHOOT = 0.22;
const STROKE_SAMPLES_PER_LEG = 10;
const ARC_OVERSHOOT_RADIANS = (6 * Math.PI) / 180;
const LOOP_STROKE_SAMPLES = 48;

/** A cut the solver made, in the piece frame, as finger samples for the chosen tool. */
export interface SolverCut {
  readonly pieceId: string;
  readonly tool: ToolId;
  readonly samples: readonly Vec2[];
  readonly cut: InterpretedCut;
}

export interface SolverStep {
  readonly slotId: string;
  readonly pieceId: string;
  readonly cuts: readonly SolverCut[];
  /** True when the piece needed no cut and was placed with a tap. */
  readonly tapped: boolean;
}

export interface SolveResult {
  readonly solved: boolean;
  readonly nodes: number;
  readonly steps: readonly SolverStep[];
  readonly totalCuts: number;
  readonly cutsBySlab: Readonly<Record<string, number>>;
  readonly waste: number;
  readonly perfectCount: number;
}

export interface SolveOptions {
  readonly maxNodes?: number;
}

interface Candidate {
  readonly piece: PieceState;
  readonly target: Shape;
  readonly items: readonly CutItem[];
}

/** Ways to free this slot's shape from this piece, each with the cuts it takes (corner-aligned). */
function pieceSlotCandidates(session: LevelSession, slot: SlotDef, piece: PieceState): Candidate[] {
  const out: Candidate[] = [];
  const slotArea = shapeArea(slot.shape);
  if (piece.material !== slot.material || piece.thickness !== slot.thickness) return out;
  if (piece.area < slotArea - CONTAIN_EPSILON) return out;
  if (piece.material === 'glass' && piece.area > slotArea + CONTAIN_EPSILON) return out;
  const slotCorners = boundsCorners(shapeBounds(slot.shape));
  const circles = session.level.room.circles;
  const seen: Shape[] = [];
  for (const turns of slot.rotations) {
    const pieceCorners = boundsCorners(shapeBounds(rotateShapeQuarter(piece.shape, turns)));
    for (let i = 0; i < 4; i++) {
      const offset = sub(slotCorners[i], pieceCorners[i]);
      const toPiece = (p: Vec2): Vec2 => roomToPiece(p, turns as QuarterTurns, offset);
      const target = mapShape(slot.shape, toPiece);
      if (
        seen.some(
          (t) => distance(t.outer[0], target.outer[0]) < 1e-9 && t.outer.length === target.outer.length,
        )
      )
        continue;
      seen.push(target);
      if (intersectionArea(target, piece.shape) < slotArea - CONTAIN_EPSILON) continue;
      const localCircles: Circle[] = circles.map((c) => ({ center: toPiece(c.center), radius: c.radius }));
      const items = planCuts(piece.shape, target, localCircles);
      if (!items) continue;
      if (items.some((item) => !session.level.tools.includes(itemTool(item)))) continue;
      out.push({ piece, target, items });
    }
  }
  return out;
}

function slotCandidates(session: LevelSession, slot: SlotDef): Candidate[] {
  const out: Candidate[] = [];
  for (const piece of session.bench) {
    for (const c of pieceSlotCandidates(session, slot, piece)) {
      if (c.items.length > session.cutsLeft(piece.id) && c.items.length > 0) continue;
      out.push(c);
    }
  }
  return out.sort((a, b) => a.items.length - b.items.length || a.piece.area - b.piece.area);
}

/** A cut that would bring a piece closer to filling an open slot ("guide" for the smart magnet). */
export interface GuideItem {
  readonly slotId: string;
  readonly item: CutItem;
  /** Finger samples that make exactly this cut, in the piece frame. */
  readonly samples: readonly Vec2[];
}

/** Every cut of every way this piece could fill an open slot, without repeats. */
export function guideItemsFor(session: LevelSession, pieceId: string): GuideItem[] {
  const piece = session.piece(pieceId);
  if (!piece) return [];
  const out: GuideItem[] = [];
  const keys = new Set<string>();
  for (const slot of session.compatibleOpenSlots(piece)) {
    for (const candidate of pieceSlotCandidates(session, slot, piece)) {
      for (const item of candidate.items) {
        const samples = strokeForItem(item);
        const key = `${item.kind}:${samples.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(';')}`;
        if (keys.has(key)) continue;
        keys.add(key);
        out.push({ slotId: slot.id, item, samples });
      }
    }
  }
  return out;
}

/** Finger samples that make exactly the given planned cut with its tool. */
export function strokeForItem(item: CutItem): Vec2[] {
  switch (item.kind) {
    case 'straight': {
      const dir = normalize(sub(item.b, item.a));
      return [sub(item.a, scale(dir, STROKE_OVERSHOOT)), add(item.b, scale(dir, STROKE_OVERSHOOT))];
    }
    case 'notch': {
      const [p0, corner, p1] = item.points;
      const start = sub(p0, scale(normalize(sub(corner, p0)), STROKE_OVERSHOOT));
      const end = add(p1, scale(normalize(sub(p1, corner)), STROKE_OVERSHOOT));
      const legA = Array.from({ length: STROKE_SAMPLES_PER_LEG }, (_, k) =>
        lerp(start, corner, k / STROKE_SAMPLES_PER_LEG),
      );
      const legB = Array.from({ length: STROKE_SAMPLES_PER_LEG + 1 }, (_, k) =>
        lerp(corner, end, k / STROKE_SAMPLES_PER_LEG),
      );
      return [...legA, ...legB];
    }
    case 'arc': {
      const { center, radius } = item.circle;
      const angle = (p: Vec2): number => Math.atan2(p.y - center.y, p.x - center.x);
      const first = angle(item.points[0]);
      let sweep = 0;
      for (let i = 1; i < item.points.length; i++) {
        let d = angle(item.points[i]) - angle(item.points[i - 1]);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        sweep += d;
      }
      const dir = Math.sign(sweep);
      const start = first - dir * ARC_OVERSHOOT_RADIANS;
      const total = sweep + dir * ARC_OVERSHOOT_RADIANS * 2;
      const count = Math.max(12, Math.ceil(Math.abs(total) / (Math.PI / 60)));
      return Array.from({ length: count + 1 }, (_, k) =>
        add(center, fromAngle(start + (total * k) / count, radius)),
      );
    }
    case 'loop': {
      if (item.circle) {
        const { center, radius } = item.circle;
        return Array.from({ length: LOOP_STROKE_SAMPLES + 1 }, (_, k) =>
          add(center, fromAngle((k / LOOP_STROKE_SAMPLES) * Math.PI * 2, radius)),
        );
      }
      const pts = item.points;
      const stroke: Vec2[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        for (let k = 0; k < STROKE_SAMPLES_PER_LEG; k++) stroke.push(lerp(a, b, k / STROKE_SAMPLES_PER_LEG));
      }
      stroke.push(pts[0]);
      return stroke;
    }
  }
}

function holderOf(pieces: readonly PieceState[], target: Shape): PieceState | null {
  let best: PieceState | null = null;
  let bestArea = 0;
  for (const p of pieces) {
    const a = intersectionArea(p.shape, target);
    if (a > bestArea) {
      bestArea = a;
      best = p;
    }
  }
  return best;
}

const placedIds = (events: readonly SessionEvent[]): Set<string> =>
  new Set(events.flatMap((e) => (e.type === 'placed' ? [e.piece.id] : [])));

/** Plays one candidate on the session. Returns the cuts made, or null if it did not fill a slot. */
function playCandidate(session: LevelSession, candidate: Candidate, slotId: string): SolverStep | null {
  const filledBefore = session.fills.size;
  const cuts: SolverCut[] = [];
  let pieceId = candidate.piece.id;
  const targetArea = shapeArea(candidate.target);

  if (candidate.items.length === 0) {
    session.place(pieceId);
    return session.fills.size > filledBefore ? { slotId, pieceId, cuts, tapped: true } : null;
  }
  for (const item of candidate.items) {
    const tool = itemTool(item);
    const samples = strokeForItem(item);
    const cut = session.interpret(pieceId, tool, samples);
    if (!cut) return null;
    const result = session.cut(pieceId, cut, tool);
    if (!result.ok) return null;
    cuts.push({ pieceId, tool, samples, cut });
    const cutEvent = result.events.find((e) => e.type === 'cut');
    if (!cutEvent || cutEvent.type !== 'cut') return null;
    const holder = holderOf(cutEvent.pieces, candidate.target);
    if (!holder || intersectionArea(holder.shape, candidate.target) < targetArea - CONTAIN_EPSILON)
      return null;
    if (placedIds(result.events).has(holder.id)) break;
    if (!session.piece(holder.id)) return null;
    pieceId = holder.id;
  }
  if (session.piece(pieceId)) session.place(pieceId);
  return session.fills.size > filledBefore
    ? { slotId, pieceId: candidate.piece.id, cuts, tapped: false }
    : null;
}

/** Throws away the least promising piece so the next slab can come onto a full bench. */
function makeRoom(session: LevelSession): boolean {
  if (session.queueCount === 0 || session.bench.length === 0) return false;
  const smallest = [...session.bench].sort((a, b) => a.area - b.area)[0];
  session.discard(smallest.id);
  return true;
}

class Search {
  nodes = 0;
  constructor(private readonly maxNodes: number) {}

  run(session: LevelSession, steps: SolverStep[]): { session: LevelSession; steps: SolverStep[] } | null {
    if (session.complete) return { session, steps };
    if (++this.nodes > this.maxNodes) return null;
    const slots = [...session.openSlots].sort((a, b) => shapeArea(b.shape) - shapeArea(a.shape));
    for (const slot of slots) {
      const candidates = slotCandidates(session, slot).slice(0, MAX_BRANCH);
      if (candidates.length === 0) continue;
      for (const candidate of candidates) {
        const trial = session.clone();
        const step = playCandidate(trial, candidate, slot.id);
        if (!step) continue;
        const solved = this.run(trial, [...steps, step]);
        if (solved) return solved;
        if (this.nodes > this.maxNodes) return null;
      }
      return null;
    }
    const trial = session.clone();
    return makeRoom(trial) ? this.run(trial, steps) : null;
  }
}

export function solveSession(start: LevelSession, options: SolveOptions = {}): SolveResult {
  const search = new Search(options.maxNodes ?? DEFAULT_MAX_NODES);
  const found = search.run(start.clone(), []);
  if (!found) {
    return {
      solved: false,
      nodes: search.nodes,
      steps: [],
      totalCuts: 0,
      cutsBySlab: {},
      waste: 1,
      perfectCount: 0,
    };
  }
  const stats = found.session.stats();
  return {
    solved: true,
    nodes: search.nodes,
    steps: found.steps,
    totalCuts: stats.cuts,
    cutsBySlab: found.session.slabCutsUsed(),
    waste: wasteOf(stats),
    perfectCount: stats.placements.filter((p) => p.grade === 'perfect').length,
  };
}

export function solveLevel(level: LevelDef, options: SolveOptions = {}): SolveResult {
  const session = new LevelSession(level);
  session.start();
  return solveSession(session, options);
}
