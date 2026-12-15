import { intersectionArea, subtract } from '../geometry/boolean';
import type { Circle } from '../geometry/circle';
import { circleRing } from '../geometry/circle';
import { ARC_SEGMENTS_PER_TURN } from '../geometry/constants';
import type { CutPath } from '../geometry/cut';
import { cutShape } from '../geometry/cut';
import type { Ring } from '../geometry/ring';
import { distanceToRings } from '../geometry/segment';
import type { Shape } from '../geometry/shape';
import { pointInShape, shapeArea } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import { add, cross, distance, lerp, normalize, perp, scale, sub } from '../geometry/vec';
import type { ToolId } from './types';
import { TOOL_ORDER, toolRank } from './types';

/** One cut a tiler would make to free the target shape from a piece. Coordinates are in the piece frame. */
export type CutItem =
  | { readonly kind: 'straight'; readonly a: Vec2; readonly b: Vec2 }
  | { readonly kind: 'notch'; readonly points: readonly [Vec2, Vec2, Vec2] }
  | { readonly kind: 'arc'; readonly circle: Circle; readonly points: readonly Vec2[] }
  | { readonly kind: 'loop'; readonly points: readonly Vec2[]; readonly circle?: Circle };

const BOUNDARY_EPSILON = 1e-6;
const CIRCLE_EPSILON = 1e-6;
const MAX_ARC_CHORD_FACTOR = 1.001;
const KIND_ORDER: Record<CutItem['kind'], number> = { straight: 0, notch: 1, arc: 2, loop: 3 };
const ITEM_TOOL: Record<CutItem['kind'], ToolId> = {
  straight: 'glassCutter',
  notch: 'wetSaw',
  arc: 'grinder',
  loop: 'laser',
};
const RESULT_MATCH = 0.9995;

export function requiredTool(items: readonly CutItem[]): ToolId {
  let rank = 0;
  for (const item of items) rank = Math.max(rank, toolRank(ITEM_TOOL[item.kind]));
  return TOOL_ORDER[rank];
}

export const itemTool = (item: CutItem): ToolId => ITEM_TOOL[item.kind];

const circleRings = new WeakMap<Circle, Ring>();

/** Polygonised circle exactly as the room and the arc tools draw it. */
function polygonOf(circle: Circle): Ring {
  let ring = circleRings.get(circle);
  if (!ring) {
    ring = circleRing(circle);
    circleRings.set(circle, ring);
  }
  return ring;
}

const onCirclePolygon = (p: Vec2, c: Circle): boolean =>
  Math.abs(distance(p, c.center) - c.radius) < c.radius * 1e-3 &&
  distanceToRings(p, [polygonOf(c)]) < CIRCLE_EPSILON;

function circleOfEdge(a: Vec2, b: Vec2, circles: readonly Circle[]): Circle | null {
  for (const c of circles) {
    const maxChord = 2 * c.radius * Math.sin(Math.PI / ARC_SEGMENTS_PER_TURN) * MAX_ARC_CHORD_FACTOR + 1e-9;
    if (distance(a, b) <= maxChord && onCirclePolygon(a, c) && onCirclePolygon(b, c)) return c;
  }
  return null;
}

function ringOnCircle(ring: readonly Vec2[], circles: readonly Circle[]): Circle | undefined {
  return circles.find((c) => ring.every((p) => onCirclePolygon(p, c)));
}

interface Edge {
  readonly a: Vec2;
  readonly b: Vec2;
}

function residualLoop(piece: Shape, target: Shape, chain: readonly Vec2[]): Vec2[] | null {
  const mid = lerp(chain[1], chain[2], 0.5);
  const outward = scale(normalize(perp(sub(chain[2], chain[1]))), -1e-4);
  const probe = add(mid, outward);
  const component = subtract(piece, target).find((s) => pointInShape(probe, s));
  return component ? [...component.outer] : null;
}

function groupRun(
  run: readonly Edge[],
  circles: readonly Circle[],
  piece: Shape,
  target: Shape,
): CutItem[] | null {
  const items: CutItem[] = [];
  let straight: Edge[] = [];
  let arc: { circle: Circle; points: Vec2[] } | null = null;

  const flushStraight = (): boolean => {
    if (straight.length === 1) items.push({ kind: 'straight', a: straight[0].a, b: straight[0].b });
    else if (straight.length === 2)
      items.push({ kind: 'notch', points: [straight[0].a, straight[0].b, straight[1].b] });
    else if (straight.length > 2) {
      const chain = [straight[0].a, ...straight.map((e) => e.b)];
      const loop = residualLoop(piece, target, chain);
      if (!loop) return false;
      items.push({ kind: 'loop', points: loop });
    }
    straight = [];
    return true;
  };
  const flushArc = (): void => {
    if (arc) items.push({ kind: 'arc', circle: arc.circle, points: arc.points });
    arc = null;
  };

  for (const edge of run) {
    const circle = circleOfEdge(edge.a, edge.b, circles);
    if (circle) {
      if (!flushStraight()) return null;
      if (arc && arc.circle === circle) arc.points.push(edge.b);
      else {
        flushArc();
        arc = { circle, points: [edge.a, edge.b] };
      }
      continue;
    }
    flushArc();
    const last = straight[straight.length - 1];
    const reflex = last ? cross(sub(last.b, last.a), sub(edge.b, edge.a)) < 0 : false;
    if (last && !reflex && !flushStraight()) return null;
    straight.push(edge);
  }
  if (!flushStraight()) return null;
  flushArc();
  return items;
}

/**
 * Cuts needed to free `target` from `piece`, both in the piece frame with target inside piece.
 * Returns null when the target cannot be produced by the available cut kinds.
 */
export function planCuts(piece: Shape, target: Shape, circles: readonly Circle[]): CutItem[] | null {
  const pieceRings = [piece.outer, ...piece.holes];
  const ring = target.outer;
  const n = ring.length;
  const onBoundary = (e: Edge): boolean =>
    distanceToRings(e.a, pieceRings) < BOUNDARY_EPSILON &&
    distanceToRings(e.b, pieceRings) < BOUNDARY_EPSILON &&
    distanceToRings(lerp(e.a, e.b, 0.5), pieceRings) < BOUNDARY_EPSILON;
  const edges: Edge[] = ring.map((a, i) => ({ a, b: ring[(i + 1) % n] }));
  const boundaryFlags = edges.map(onBoundary);
  const firstBoundary = boundaryFlags.indexOf(true);
  if (firstBoundary < 0) return null;

  const items: CutItem[] = [];
  let run: Edge[] = [];
  for (let k = 1; k <= n; k++) {
    const i = (firstBoundary + k) % n;
    if (boundaryFlags[i]) {
      if (run.length > 0) {
        const grouped = groupRun(run, circles, piece, target);
        if (!grouped) return null;
        items.push(...grouped);
        run = [];
      }
    } else {
      run.push(edges[i]);
    }
  }
  for (const hole of target.holes) {
    const circle = ringOnCircle(hole, circles);
    items.push(circle ? { kind: 'loop', points: [...hole], circle } : { kind: 'loop', points: [...hole] });
  }
  return items.sort((x, y) => KIND_ORDER[x.kind] - KIND_ORDER[y.kind]);
}

export function itemToPath(item: CutItem): CutPath {
  switch (item.kind) {
    case 'straight':
      return { kind: 'open', points: [item.a, item.b] };
    case 'notch':
      return { kind: 'open', points: item.points };
    case 'arc':
      return { kind: 'open', points: item.points };
    case 'loop':
      return { kind: 'closed', points: item.points };
  }
}

/** Piece among `pieces` that holds most of `target`. */
export function pieceHolding(pieces: readonly Shape[], target: Shape): Shape | null {
  let best: Shape | null = null;
  let bestArea = 0;
  for (const p of pieces) {
    const a = intersectionArea(p, target);
    if (a > bestArea) {
      bestArea = a;
      best = p;
    }
  }
  return best;
}

/** Applies the raw cut paths (no gesture snapping) and checks that exactly the target remains. */
export function planProducesTarget(piece: Shape, target: Shape, items: readonly CutItem[]): boolean {
  let current = piece;
  for (const item of items) {
    const outcome = cutShape(current, itemToPath(item));
    if (!outcome) return false;
    const holder = pieceHolding(outcome.pieces, target);
    if (!holder) return false;
    current = holder;
  }
  const targetArea = shapeArea(target);
  const overlap = intersectionArea(current, target);
  return overlap / targetArea >= RESULT_MATCH && overlap / shapeArea(current) >= RESULT_MATCH;
}
