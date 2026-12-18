import type { Circle } from '../geometry/circle';
import type { Ring } from '../geometry/ring';
import type { Shape } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import { vec } from '../geometry/vec';
import type { LevelDef, ObstacleDef, RoomGeometry, SlabDef, SlotDef, TileDef } from './types';

/** Coordinates are stored with this many decimals; far below anything the fit test can see. */
const DECIMALS = 1e9;

type FlatRing = number[];
interface FlatShape {
  o: FlatRing;
  h?: FlatRing[];
}
interface FlatCircle {
  c: [number, number];
  r: number;
}

const round = (v: number): number => Math.round(v * DECIMALS) / DECIMALS;
const flatRing = (ring: Ring): FlatRing => ring.flatMap((p) => [round(p.x), round(p.y)]);
const flatShape = (s: Shape): FlatShape =>
  s.holes.length ? { o: flatRing(s.outer), h: s.holes.map(flatRing) } : { o: flatRing(s.outer) };
const flatVec = (v: Vec2): [number, number] => [round(v.x), round(v.y)];
const flatCircle = (c: Circle): FlatCircle => ({ c: flatVec(c.center), r: round(c.radius) });

function readRing(flat: FlatRing): Ring {
  const ring: Vec2[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) ring.push(vec(flat[i], flat[i + 1]));
  return ring;
}
const readShape = (f: FlatShape): Shape => ({ outer: readRing(f.o), holes: (f.h ?? []).map(readRing) });
const readVec = ([x, y]: [number, number]): Vec2 => vec(x, y);
const readCircle = (f: FlatCircle): Circle => ({ center: readVec(f.c), radius: f.r });

export function serializeLevel(level: LevelDef): unknown {
  const circleIndex = (c: Circle | undefined): number => (c ? level.room.circles.indexOf(c) : -1);
  return {
    ...level,
    room: {
      floor: level.room.floor.map(flatShape),
      outline: flatShape(level.room.outline),
      obstacles: level.room.obstacles.map((o) => ({
        kind: o.kind,
        shape: flatShape(o.shape),
        circle: circleIndex(o.circle),
      })),
      circles: level.room.circles.map(flatCircle),
      gridOrigin: flatVec(level.room.gridOrigin),
      bounds: level.room.bounds,
    },
    tiles: level.tiles.map((t) =>
      t.accent
        ? { shape: flatShape(t.shape), cellOrigin: flatVec(t.cellOrigin), accent: true }
        : { shape: flatShape(t.shape), cellOrigin: flatVec(t.cellOrigin) },
    ),
    slots: level.slots.map((s) => ({ ...s, shape: flatShape(s.shape), cellOrigin: flatVec(s.cellOrigin) })),
    slabs: level.slabs.map((s) => ({ ...s, shape: flatShape(s.shape) })),
  };
}

interface FlatLevel extends Omit<LevelDef, 'room' | 'tiles' | 'slots' | 'slabs'> {
  room: {
    floor: FlatShape[];
    outline: FlatShape;
    obstacles: { kind: ObstacleDef['kind']; shape: FlatShape; circle: number }[];
    circles: FlatCircle[];
    gridOrigin: [number, number];
    bounds: RoomGeometry['bounds'];
  };
  tiles: { shape: FlatShape; cellOrigin: [number, number]; accent?: boolean }[];
  slots: (Omit<SlotDef, 'shape' | 'cellOrigin'> & { shape: FlatShape; cellOrigin: [number, number] })[];
  slabs: (Omit<SlabDef, 'shape'> & { shape: FlatShape })[];
}

export function deserializeLevel(raw: unknown): LevelDef {
  const flat = raw as FlatLevel;
  const circles = flat.room.circles.map(readCircle);
  const room: RoomGeometry = {
    floor: flat.room.floor.map(readShape),
    outline: readShape(flat.room.outline),
    obstacles: flat.room.obstacles.map((o) => {
      const circle = o.circle >= 0 ? circles[o.circle] : undefined;
      return circle
        ? { kind: o.kind, shape: readShape(o.shape), circle }
        : { kind: o.kind, shape: readShape(o.shape) };
    }),
    circles,
    gridOrigin: readVec(flat.room.gridOrigin),
    bounds: flat.room.bounds,
  };
  const tiles: TileDef[] = flat.tiles.map((t) =>
    t.accent
      ? { shape: readShape(t.shape), cellOrigin: readVec(t.cellOrigin), accent: true }
      : { shape: readShape(t.shape), cellOrigin: readVec(t.cellOrigin) },
  );
  const slots: SlotDef[] = flat.slots.map((s) => ({
    ...s,
    shape: readShape(s.shape),
    cellOrigin: readVec(s.cellOrigin),
  }));
  const slabs: SlabDef[] = flat.slabs.map((s) => ({ ...s, shape: readShape(s.shape) }));
  return { ...flat, room, tiles, slots, slabs };
}
