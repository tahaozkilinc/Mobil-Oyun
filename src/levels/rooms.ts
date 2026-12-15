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
  const cutW = rng.stepped(1.25, w - 1.5, LAYOUT_STEP);
  const cutH = rng.stepped(1.25, h - 1.5, LAYOUT_STEP);
  const c = cornerPoint(rng.int(0, 3), w, h);
  const x = c.x === 0 ? 0 : w - cutW;
  const y = c.y === 0 ? 0 : h - cutH;
  return { outline: carveRect(w, h, [rectShape(x, y, cutW, cutH)]), obstacles: [], circles: [] };
}

function slanted(rng: Rng, w: number, h: number): Draft {
  const corners = rng.shuffle([0, 1, 2, 3]).slice(0, rng.int(1, 2));
  const slope = rng.pick([1, 1, 0.5, 2]);
  const cuts = corners.map((corner) => {
    const runX =
      slope === 0.5
        ? rng.stepped(1, Math.min(2, w / 2), 0.25)
        : rng.stepped(0.75, Math.min(1.5, w / 2), LAYOUT_STEP);
    const runY = Math.min(runX * slope, Math.floor(h / 2 / 0.25) * 0.25);
    const c = cornerPoint(corner, w, h);
    const sx = c.x === 0 ? 1 : -1;
    const sy = c.y === 0 ? 1 : -1;
    return makeShape([c, vec(c.x + sx * (runY / slope), c.y), vec(c.x, c.y + sy * runY)]);
  });
  return { outline: carveRect(w, h, cuts), obstacles: [], circles: [] };
}

function columns(rng: Rng, w: number, h: number): Draft {
  const count = rng.int(1, 2);
  const obstacles: ObstacleDef[] = [];
  for (let i = 0; i < count; i++) {
    const size = rng.pick(COLUMN_SIZES);
    const x = rng.stepped(MIN_WALL_CLEARANCE, w - size - MIN_WALL_CLEARANCE, LAYOUT_STEP);
    const y = rng.stepped(MIN_WALL_CLEARANCE, h - size - MIN_WALL_CLEARANCE, LAYOUT_STEP);
    const overlaps = obstacles.some((o) => {
      const b = boundsOf(o.shape.outer);
      return x < b.maxX + 0.5 && x + size > b.minX - 0.5 && y < b.maxY + 0.5 && y + size > b.minY - 0.5;
    });
    if (!overlaps) obstacles.push({ kind: 'column', shape: rectShape(x, y, size, size) });
  }
  return { outline: rectRing(0, 0, w, h), obstacles, circles: [] };
}

function pool(rng: Rng, w: number, h: number): Draft {
  const radius = rng.stepped(0.875, Math.min(1.5, Math.min(w, h) / 2 - 0.875), LAYOUT_STEP);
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
  const chamfer = rng.stepped(0.75, Math.min(1.25, w / 4), LAYOUT_STEP);
  const radius = rng.stepped(0.75, Math.min(1.125, w / 4), LAYOUT_STEP);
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
  const count = rng.int(1, 3);
  for (let i = 0; i < count * 3 && obstacles.length < count; i++) {
    const cx = rng.int(1, Math.max(1, cellsX - 1));
    const cy = rng.int(1, Math.max(1, cellsY - 1));
    const key = `${cx},${cy}`;
    if (used.has(key)) continue;
    const cellX = gridOrigin.x + cx;
    const cellY = gridOrigin.y + cy;
    if (cellX + 1 > w || cellY + 1 > h || cellX < 0 || cellY < 0) continue;
    used.add(key);
    if (rng.chance(0.25)) {
      const bw = rng.stepped(0.25, 0.5, LAYOUT_STEP);
      const bh = rng.stepped(0.25, 0.5, LAYOUT_STEP);
      const bx = cellX + rng.stepped(0.25, 1 - bw - 0.25, LAYOUT_STEP);
      const by = cellY + rng.stepped(0.25, 1 - bh - 0.25, LAYOUT_STEP);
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
    obstacles.push({ kind: radius < 0.2 ? 'drain' : 'pipe', shape: makeShape(circleRing(circle)), circle });
    circles.push(circle);
  }
  return { outline: rectRing(0, 0, w, h), obstacles, circles };
}

function courtyard(rng: Rng, w: number, h: number): Draft {
  const radius = rng.stepped(0.875, 1.25, LAYOUT_STEP);
  const center = vec(
    Math.round(w / 2 / LAYOUT_STEP) * LAYOUT_STEP,
    Math.round(h / 2 / LAYOUT_STEP) * LAYOUT_STEP,
  );
  const circle: Circle = { center, radius };
  const obstacles: ObstacleDef[] = [{ kind: 'fountain', shape: makeShape(circleRing(circle)), circle }];
  const size = 0.5;
  const x = rng.stepped(0.5, 1, LAYOUT_STEP);
  obstacles.push({ kind: 'column', shape: rectShape(x, h - 1.125, size, size) });
  obstacles.push({ kind: 'column', shape: rectShape(w - x - size, h - 1.125, size, size) });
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
  const gridOrigin = vec(-rng.stepped(0, 0.875, LAYOUT_STEP), -rng.stepped(0, 0.875, LAYOUT_STEP));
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
