import { subtract } from '../geometry/boolean';
import { boundsOf } from '../geometry/bounds';
import type { Circle } from '../geometry/circle';
import { circleRing } from '../geometry/circle';
import type { Shape } from '../geometry/shape';
import { makeShape, rectShape, shapeArea } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import { vec } from '../geometry/vec';
import type { Rng } from './rng';
import type { Archetype, ObstacleDef, RoomGeometry } from './types';

/** Room walls and obstacle edges sit on this grid so straight cuts land on ruler ticks. */
export const LAYOUT_STEP = 1 / 8;
/** Pipe centres are finer so that holes can sit anywhere a plumber would put them. */
const PIPE_STEP = 1 / 16;
const PIPE_RADII = [3 / 16, 1 / 4, 5 / 16];
const COLUMN_SIZES = [0.375, 0.5, 0.625, 0.75];
const MIN_WALL_CLEARANCE = 0.75;
/** Smallest corner taken out of an L-shaped room, and the wall it must leave standing. */
const L_CUT_MIN = 1.25;
const L_WALL_KEEP = 1.5;
const MAX_SLANTED_CORNERS = 2;
const SLANT_RUN_MIN = 0.75;
const SLANT_RUN_MAX = 1.5;
/** Shallow 1:2 walls use a coarser run so that their crossings stay on the ruler grid. */
const SHALLOW_RUN_STEP = 0.25;
const SHALLOW_RUN_MIN = 1;
const SHALLOW_RUN_MAX = 2;
const SLOPES = [1, 1, 0.5, 2];
const MAX_COLUMNS = 2;
const COLUMN_SPACING = 0.5;
const POOL_RADIUS_MIN = 0.875;
const POOL_RADIUS_MAX = 1.5;
const HAMAM_CHAMFER_MIN = 0.75;
const HAMAM_CHAMFER_MAX = 1.25;
const HAMAM_STONE_MIN = 0.75;
const HAMAM_STONE_MAX = 1.125;
const MAX_PIPES = 3;
const PIPE_BOX_CHANCE = 0.25;
const PIPE_BOX_MIN = 0.25;
const PIPE_BOX_MAX = 0.5;
const PIPE_BOX_MARGIN = 0.25;
const DRAIN_RADIUS_LIMIT = 0.2;
const FOUNTAIN_RADIUS_MIN = 0.875;
const FOUNTAIN_RADIUS_MAX = 1.25;
const COURTYARD_COLUMN_SIZE = 0.5;
const COURTYARD_COLUMN_INSET_MIN = 0.5;
const COURTYARD_COLUMN_INSET_MAX = 1;
const COURTYARD_COLUMN_FROM_BACK = 1.125;
const MAX_GRID_OFFSET = 0.875;

export interface RoomSize {
  readonly width: number;
  readonly depth: number;
}

interface Draft {
  outline: Vec2[];
  obstacles: ObstacleDef[];
  circles: Circle[];
}

const rectRing = (x: number, y: number, w: number, h: number): Vec2[] => [
  vec(x, y),
  vec(x + w, y),
  vec(x + w, y + h),
  vec(x, y + h),
];

function cornerPoint(corner: number, w: number, h: number): Vec2 {
  return vec(corner === 1 || corner === 2 ? w : 0, corner >= 2 ? h : 0);
}

/** Removes the given shapes from a rectangle and returns the single remaining outline. */
function carveRect(w: number, h: number, cuts: readonly Shape[]): Vec2[] {
  let shapes: Shape[] = [rectShape(0, 0, w, h)];
  for (const cut of cuts) shapes = shapes.flatMap((s) => subtract(s, cut));
  const largest = shapes.reduce((a, b) => (shapeArea(a) >= shapeArea(b) ? a : b));
  return [...largest.outer];
}

function lshape(rng: Rng, w: number, h: number): Draft {
  const cutW = rng.stepped(L_CUT_MIN, w - L_WALL_KEEP, LAYOUT_STEP);
  const cutH = rng.stepped(L_CUT_MIN, h - L_WALL_KEEP, LAYOUT_STEP);
  const c = cornerPoint(rng.int(0, 3), w, h);
  const x = c.x === 0 ? 0 : w - cutW;
  const y = c.y === 0 ? 0 : h - cutH;
  return { outline: carveRect(w, h, [rectShape(x, y, cutW, cutH)]), obstacles: [], circles: [] };
}

function slanted(rng: Rng, w: number, h: number): Draft {
  const corners = rng.shuffle([0, 1, 2, 3]).slice(0, rng.int(1, MAX_SLANTED_CORNERS));
  const slope = rng.pick(SLOPES);
  const cuts = corners.map((corner) => {
    const runX =
      slope === 0.5
        ? rng.stepped(SHALLOW_RUN_MIN, Math.min(SHALLOW_RUN_MAX, w / 2), SHALLOW_RUN_STEP)
        : rng.stepped(SLANT_RUN_MIN, Math.min(SLANT_RUN_MAX, w / 2), LAYOUT_STEP);
    const runY = Math.min(runX * slope, Math.floor(h / 2 / SHALLOW_RUN_STEP) * SHALLOW_RUN_STEP);
    const c = cornerPoint(corner, w, h);
    const sx = c.x === 0 ? 1 : -1;
    const sy = c.y === 0 ? 1 : -1;
    return makeShape([c, vec(c.x + sx * (runY / slope), c.y), vec(c.x, c.y + sy * runY)]);
  });
  return { outline: carveRect(w, h, cuts), obstacles: [], circles: [] };
}

function columns(rng: Rng, w: number, h: number): Draft {
  const count = rng.int(1, MAX_COLUMNS);
  const obstacles: ObstacleDef[] = [];
  for (let i = 0; i < count; i++) {
    const size = rng.pick(COLUMN_SIZES);
    const x = rng.stepped(MIN_WALL_CLEARANCE, w - size - MIN_WALL_CLEARANCE, LAYOUT_STEP);
    const y = rng.stepped(MIN_WALL_CLEARANCE, h - size - MIN_WALL_CLEARANCE, LAYOUT_STEP);
    const overlaps = obstacles.some((o) => {
      const b = boundsOf(o.shape.outer);
      return (
        x < b.maxX + COLUMN_SPACING &&
        x + size > b.minX - COLUMN_SPACING &&
        y < b.maxY + COLUMN_SPACING &&
        y + size > b.minY - COLUMN_SPACING
      );
    });
    if (!overlaps) obstacles.push({ kind: 'column', shape: rectShape(x, y, size, size) });
  }
  return { outline: rectRing(0, 0, w, h), obstacles, circles: [] };
}

function pool(rng: Rng, w: number, h: number): Draft {
  const radius = rng.stepped(
    POOL_RADIUS_MIN,
    Math.min(POOL_RADIUS_MAX, Math.min(w, h) / 2 - MIN_WALL_CLEARANCE),
    LAYOUT_STEP,
  );
  const cx = rng.stepped(radius + MIN_WALL_CLEARANCE, w - radius - MIN_WALL_CLEARANCE, LAYOUT_STEP);
  const cy = rng.stepped(radius + MIN_WALL_CLEARANCE, h - radius - MIN_WALL_CLEARANCE, LAYOUT_STEP);
  const circle: Circle = { center: vec(cx, cy), radius };
  return {
    outline: rectRing(0, 0, w, h),
    obstacles: [{ kind: 'pool', shape: makeShape(circleRing(circle)), circle }],
    circles: [circle],
  };
}

function octagon(size: number, chamfer: number): Vec2[] {
  return [
    vec(chamfer, 0),
    vec(size - chamfer, 0),
    vec(size, chamfer),
    vec(size, size - chamfer),
    vec(size - chamfer, size),
    vec(chamfer, size),
    vec(0, size - chamfer),
    vec(0, chamfer),
  ];
}

function hamam(rng: Rng, w: number): Draft {
  const chamfer = rng.stepped(HAMAM_CHAMFER_MIN, Math.min(HAMAM_CHAMFER_MAX, w / 4), LAYOUT_STEP);
  const radius = rng.stepped(HAMAM_STONE_MIN, Math.min(HAMAM_STONE_MAX, w / 4), LAYOUT_STEP);
  const center = vec(
    Math.round(w / 2 / LAYOUT_STEP) * LAYOUT_STEP,
    Math.round(w / 2 / LAYOUT_STEP) * LAYOUT_STEP,
  );
  const circle: Circle = { center, radius };
  return {
    outline: octagon(w, chamfer),
    obstacles: [{ kind: 'stone', shape: makeShape(circleRing(circle)), circle }],
    circles: [circle],
  };
}

function pipes(rng: Rng, w: number, h: number, gridOrigin: Vec2): Draft {
  const obstacles: ObstacleDef[] = [];
  const circles: Circle[] = [];
  const cellsX = Math.floor(w - gridOrigin.x);
  const cellsY = Math.floor(h - gridOrigin.y);
  const used = new Set<string>();
  const count = rng.int(1, MAX_PIPES);
  for (let i = 0; i < count * 3 && obstacles.length < count; i++) {
    const cx = rng.int(1, Math.max(1, cellsX - 1));
    const cy = rng.int(1, Math.max(1, cellsY - 1));
    const key = `${cx},${cy}`;
    if (used.has(key)) continue;
    const cellX = gridOrigin.x + cx;
    const cellY = gridOrigin.y + cy;
    if (cellX + 1 > w || cellY + 1 > h || cellX < 0 || cellY < 0) continue;
    used.add(key);
    if (rng.chance(PIPE_BOX_CHANCE)) {
      const bw = rng.stepped(PIPE_BOX_MIN, PIPE_BOX_MAX, LAYOUT_STEP);
      const bh = rng.stepped(PIPE_BOX_MIN, PIPE_BOX_MAX, LAYOUT_STEP);
      const bx = cellX + rng.stepped(PIPE_BOX_MARGIN, 1 - bw - PIPE_BOX_MARGIN, LAYOUT_STEP);
      const by = cellY + rng.stepped(PIPE_BOX_MARGIN, 1 - bh - PIPE_BOX_MARGIN, LAYOUT_STEP);
      obstacles.push({ kind: 'box', shape: rectShape(bx, by, bw, bh) });
      continue;
    }
    const radius = rng.pick(PIPE_RADII);
    const margin = radius + PIPE_STEP * 2;
    const center = vec(
      cellX + rng.stepped(margin, 1 - margin, PIPE_STEP),
      cellY + rng.stepped(margin, 1 - margin, PIPE_STEP),
    );
    const circle: Circle = { center, radius };
    obstacles.push({
      kind: radius < DRAIN_RADIUS_LIMIT ? 'drain' : 'pipe',
      shape: makeShape(circleRing(circle)),
      circle,
    });
    circles.push(circle);
  }
  return { outline: rectRing(0, 0, w, h), obstacles, circles };
}

function courtyard(rng: Rng, w: number, h: number): Draft {
  const radius = rng.stepped(FOUNTAIN_RADIUS_MIN, FOUNTAIN_RADIUS_MAX, LAYOUT_STEP);
  const center = vec(
    Math.round(w / 2 / LAYOUT_STEP) * LAYOUT_STEP,
    Math.round(h / 2 / LAYOUT_STEP) * LAYOUT_STEP,
  );
  const circle: Circle = { center, radius };
  const obstacles: ObstacleDef[] = [{ kind: 'fountain', shape: makeShape(circleRing(circle)), circle }];
  const size = COURTYARD_COLUMN_SIZE;
  const x = rng.stepped(COURTYARD_COLUMN_INSET_MIN, COURTYARD_COLUMN_INSET_MAX, LAYOUT_STEP);
  obstacles.push({ kind: 'column', shape: rectShape(x, h - COURTYARD_COLUMN_FROM_BACK, size, size) });
  obstacles.push({
    kind: 'column',
    shape: rectShape(w - x - size, h - COURTYARD_COLUMN_FROM_BACK, size, size),
  });
  return { outline: rectRing(0, 0, w, h), obstacles, circles: [circle] };
}

function draftRoom(archetype: Archetype, rng: Rng, size: RoomSize, gridOrigin: Vec2): Draft {
  const { width: w, depth: h } = size;
  switch (archetype) {
    case 'rect':
      return { outline: rectRing(0, 0, w, h), obstacles: [], circles: [] };
    case 'lshape':
      return lshape(rng, w, h);
    case 'slanted':
      return slanted(rng, w, h);
    case 'columns':
      return columns(rng, w, h);
    case 'pool':
      return pool(rng, w, h);
    case 'hamam':
      return hamam(rng, w);
    case 'pipes':
      return pipes(rng, w, h, gridOrigin);
    case 'courtyard':
      return courtyard(rng, w, h);
  }
}

export function buildRoom(archetype: Archetype, rng: Rng, size: RoomSize): RoomGeometry {
  const gridOrigin = vec(
    -rng.stepped(0, MAX_GRID_OFFSET, LAYOUT_STEP),
    -rng.stepped(0, MAX_GRID_OFFSET, LAYOUT_STEP),
  );
  const draft = draftRoom(archetype, rng, size, gridOrigin);
  const outline = makeShape(draft.outline);
  let floor: Shape[] = [outline];
  for (const obstacle of draft.obstacles) floor = floor.flatMap((f) => subtract(f, obstacle.shape));
  return {
    floor,
    outline,
    obstacles: draft.obstacles,
    circles: draft.circles,
    gridOrigin,
    bounds: boundsOf(outline.outer),
  };
}
