import { intersect } from '../geometry/boolean';
import type { Circle } from '../geometry/circle';
import type { Shape } from '../geometry/shape';
import { rectShape, shapeArea, translateShape } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import { add, scale, vec } from '../geometry/vec';
import type { CutItem } from './cutPlan';
import { planCuts, planProducesTarget, requiredTool } from './cutPlan';
import type { RoomGeometry, ToolId } from './types';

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

function localCircles(circles: readonly Circle[], origin: Vec2): Circle[] {
  return circles.map((c) => ({ center: add(c.center, scale(origin, -1)), radius: c.radius }));
}

export function extractCells(room: RoomGeometry): CellPiece[] {
  const { bounds, gridOrigin } = room;
  const pieces: CellPiece[] = [];
  const i0 = Math.floor(bounds.minX - gridOrigin.x);
  const i1 = Math.ceil(bounds.maxX - gridOrigin.x);
  const j0 = Math.floor(bounds.minY - gridOrigin.y);
  const j1 = Math.ceil(bounds.maxY - gridOrigin.y);
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const cellOrigin = vec(gridOrigin.x + i, gridOrigin.y + j);
      const cell = rectShape(cellOrigin.x, cellOrigin.y, 1, 1);
      const parts = room.floor.flatMap((f) => intersect(cell, f));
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
