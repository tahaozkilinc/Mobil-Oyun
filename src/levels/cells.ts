import { intersect, subtract } from '../geometry/boolean';
import type { Circle } from '../geometry/circle';
import { circleRing } from '../geometry/circle';
import type { Shape } from '../geometry/shape';
import { makeShape, rectShape, shapeArea, translateShape } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import { add, distance, scale, vec } from '../geometry/vec';
import type { CutItem } from './cutPlan';
import { planCuts, planProducesTarget, requiredTool } from './cutPlan';
import type { RoomGeometry, TileDef, Tiling, ToolId } from './types';

/** Floor pieces smaller than this are left to the grout and never become slots. */
export const MIN_SLOT_AREA = 0.08;
const FULL_CELL_AREA = 1 - 1e-9;
const UNIT_PLATE = rectShape(0, 0, 1, 1);

export interface CellPiece {
  readonly key: string;
  /** Shape in room coordinates. */
  readonly shape: Shape;
  /** Same shape relative to its cell's lower-left corner. */
  readonly local: Shape;
  readonly cellOrigin: Vec2;
  readonly area: number;
  readonly full: boolean;
  /** Cheapest tool that can produce this piece from a whole tile, or null if no plan exists. */
  readonly tool: ToolId | null;
  readonly cuts: readonly CutItem[];
}

/** Corner cut of an octagon tile; the diamond between four tiles has this half-diagonal. */
export const OCTAGON_CHAMFER = 0.25;
/** Radius of the disc a cabochon floor sets where four tiles meet. */
export const CABOCHON_RADIUS = 0.3125;

function localCircles(circles: readonly Circle[], origin: Vec2): Circle[] {
  return circles.map((c) => ({ center: add(c.center, scale(origin, -1)), radius: c.radius }));
}

interface GridRange {
  readonly i0: number;
  readonly i1: number;
  readonly j0: number;
  readonly j1: number;
}

function gridRange(room: RoomGeometry): GridRange {
  const { bounds, gridOrigin } = room;
  return {
    i0: Math.floor(bounds.minX - gridOrigin.x),
    i1: Math.ceil(bounds.maxX - gridOrigin.x),
    j0: Math.floor(bounds.minY - gridOrigin.y),
    j1: Math.ceil(bounds.maxY - gridOrigin.y),
  };
}

/** Grid corners of the layout, where octagon diamonds and cabochon discs sit. */
function gridVertices(room: RoomGeometry): Vec2[] {
  const { i0, i1, j0, j1 } = gridRange(room);
  const out: Vec2[] = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) out.push(vec(room.gridOrigin.x + i, room.gridOrigin.y + j));
  return out;
}

/** Discs a cabochon floor puts on the grid corners that touch the room. */
export function cabochonCircles(room: RoomGeometry): Circle[] {
  const b = room.bounds;
  return gridVertices(room)
    .filter(
      (v) =>
        v.x > b.minX - CABOCHON_RADIUS &&
        v.x < b.maxX + CABOCHON_RADIUS &&
        v.y > b.minY - CABOCHON_RADIUS &&
        v.y < b.maxY + CABOCHON_RADIUS,
    )
    .map((center) => ({ center, radius: CABOCHON_RADIUS }));
}

/** The room with the circles its tiling cuts along (cabochon discs) added to its circle list. */
export function withTilingCircles(room: RoomGeometry, tiling: Tiling): RoomGeometry {
  return tiling === 'cabochon' ? { ...room, circles: [...room.circles, ...cabochonCircles(room)] } : room;
}

/** Tile outlines of one grid cell in room coordinates, before the walls and obstacles clip them. */
function cellTiles(room: RoomGeometry, tiling: Tiling, origin: Vec2, parity: number): Shape[] {
  const { x, y } = origin;
  switch (tiling) {
    case 'square':
      return [rectShape(x, y, 1, 1)];
    case 'diagonal':
      // Neighbouring cells alternate the diagonal, so the triangles form diamonds across the floor.
      return parity === 0
        ? [
            makeShape([vec(x, y), vec(x + 1, y), vec(x + 1, y + 1)]),
            makeShape([vec(x, y), vec(x + 1, y + 1), vec(x, y + 1)]),
          ]
        : [
            makeShape([vec(x, y), vec(x + 1, y), vec(x, y + 1)]),
            makeShape([vec(x + 1, y), vec(x + 1, y + 1), vec(x, y + 1)]),
          ];
    case 'octagon': {
      const c = OCTAGON_CHAMFER;
      return [
        makeShape([
          vec(x + c, y),
          vec(x + 1 - c, y),
          vec(x + 1, y + c),
          vec(x + 1, y + 1 - c),
          vec(x + 1 - c, y + 1),
          vec(x + c, y + 1),
          vec(x, y + 1 - c),
          vec(x, y + c),
        ]),
      ];
    }
    case 'cabochon': {
      let shapes: Shape[] = [rectShape(x, y, 1, 1)];
      for (const c of room.circles) {
        if (c.radius !== CABOCHON_RADIUS) continue;
        const corner = [vec(x, y), vec(x + 1, y), vec(x, y + 1), vec(x + 1, y + 1)].some(
          (p) => distance(p, c.center) < 1e-9,
        );
        if (corner) shapes = shapes.flatMap((s) => subtract(s, makeShape(circleRing(c))));
      }
      return shapes;
    }
  }
}

/** Decorative insets of octagon and cabochon floors (diamonds and discs), clipped to the floor. */
export function accentTiles(room: RoomGeometry, tiling: Tiling): TileDef[] {
  if (tiling !== 'octagon' && tiling !== 'cabochon') return [];
  const insets =
    tiling === 'octagon'
      ? gridVertices(room).map((v) => {
          const c = OCTAGON_CHAMFER;
          return {
            at: v,
            shape: makeShape([vec(v.x - c, v.y), vec(v.x, v.y - c), vec(v.x + c, v.y), vec(v.x, v.y + c)]),
          };
        })
      : room.circles
          .filter((c) => c.radius === CABOCHON_RADIUS)
          .map((c) => ({ at: c.center, shape: makeShape(circleRing(c)) }));
  const out: TileDef[] = [];
  for (const inset of insets) {
    for (const part of room.floor.flatMap((f) => intersect(inset.shape, f))) {
      if (shapeArea(part) > 1e-4) out.push({ shape: part, cellOrigin: inset.at, accent: true });
    }
  }
  return out;
}

export function extractCells(room: RoomGeometry, tiling: Tiling = 'square'): CellPiece[] {
  const { gridOrigin } = room;
  const { i0, i1, j0, j1 } = gridRange(room);
  const pieces: CellPiece[] = [];
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const cellOrigin = vec(gridOrigin.x + i, gridOrigin.y + j);
      const tiles = cellTiles(room, tiling, cellOrigin, (((i + j) % 2) + 2) % 2);
      const parts = tiles.flatMap((tile) => room.floor.flatMap((f) => intersect(tile, f)));
      parts.forEach((shape, k) => {
        const area = shapeArea(shape);
        const local = translateShape(shape, scale(cellOrigin, -1));
        const full = area >= FULL_CELL_AREA;
        const circles = localCircles(room.circles, cellOrigin);
        const plan = full ? [] : area >= MIN_SLOT_AREA ? planCuts(UNIT_PLATE, local, circles) : null;
        const producible = plan !== null && (full || planProducesTarget(UNIT_PLATE, local, plan));
        pieces.push({
          key: `${i}:${j}:${k}`,
          shape,
          local,
          cellOrigin,
          area,
          full,
          tool: producible && plan ? requiredTool(plan) : null,
          cuts: producible && plan ? plan : [],
        });
      });
    }
  }
  return pieces;
}
