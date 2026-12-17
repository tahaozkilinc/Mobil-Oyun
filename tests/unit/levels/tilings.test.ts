import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../../src/geometry/bounds';
import { makeShape, rectShape, shapeArea } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';
import {
  accentTiles,
  CABOCHON_RADIUS,
  extractCells,
  OCTAGON_CHAMFER,
  withTilingCircles,
} from '../../../src/levels/cells';
import { campaignParams } from '../../../src/levels/campaign';
import { generateLevel, isGenerated } from '../../../src/levels/generator';
import type { RoomGeometry } from '../../../src/levels/types';

function room(w: number, h: number): RoomGeometry {
  const outline = rectShape(0, 0, w, h);
  return {
    floor: [outline],
    outline,
    obstacles: [],
    circles: [],
    gridOrigin: vec(0, 0),
    bounds: boundsOf(outline.outer),
  };
}

describe('floor tilings', () => {
  it('splits every cell into two triangles with one diagonal cut each', () => {
    const cells = extractCells(room(2, 2), 'diagonal');
    expect(cells).toHaveLength(8);
    for (const c of cells) {
      expect(c.area).toBeCloseTo(0.5, 9);
      expect(c.tool).toBe('glassCutter');
      expect(c.cuts).toHaveLength(1);
    }
  });

  it('makes octagons that take four diagonal cuts, with diamonds between them', () => {
    const r = room(3, 3);
    const cells = extractCells(r, 'octagon');
    expect(cells).toHaveLength(9);
    const c = OCTAGON_CHAMFER;
    for (const cell of cells) {
      expect(cell.area).toBeCloseTo(1 - 2 * c * c, 9);
      expect(cell.full).toBe(false);
      expect(cell.cuts.map((k) => k.kind)).toEqual(['straight', 'straight', 'straight', 'straight']);
    }
    // 4x4 grid corners; the ones on the walls and corners are clipped to halves and quarters.
    const accents = accentTiles(r, 'octagon');
    expect(accents).toHaveLength(16);
    const total = accents.reduce((s, a) => s + shapeArea(a.shape), 0);
    expect(total).toBeCloseTo((9 * 4 * (c * c)) / 2, 9);
    expect(accents.every((a) => a.accent)).toBe(true);
  });

  it('rounds cabochon corners into four grinder arcs around corner discs', () => {
    const r = withTilingCircles(room(2, 2), 'cabochon');
    expect(r.circles.length).toBeGreaterThanOrEqual(9);
    const cells = extractCells(r, 'cabochon');
    expect(cells).toHaveLength(4);
    for (const cell of cells) {
      expect(cell.area).toBeCloseTo(1 - Math.PI * CABOCHON_RADIUS ** 2, 2);
      expect(cell.tool).toBe('grinder');
      expect(cell.cuts.filter((k) => k.kind === 'arc')).toHaveLength(4);
    }
    expect(accentTiles(r, 'cabochon').length).toBeGreaterThanOrEqual(9);
  });

  it('leaves square floors exactly as before', () => {
    const cells = extractCells(room(2, 1), 'square');
    expect(cells.map((c) => c.full)).toEqual([true, true]);
    expect(accentTiles(room(2, 1), 'square')).toEqual([]);
  });

  it('introduces each tiling once in the campaign and generates the intro rooms', () => {
    const intros = [9, 31, 45].map((i) => campaignParams(i));
    expect(intros.map((p) => [p.introduces, p.tiling])).toEqual([
      ['diagonal', 'diagonal'],
      ['octagon', 'octagon'],
      ['cabochon', 'cabochon'],
    ]);
    for (const p of intros.slice(0, 2)) {
      const result = generateLevel(p);
      expect(isGenerated(result)).toBe(true);
      if (isGenerated(result)) {
        expect(result.level.tiling).toBe(p.tiling);
        expect(result.solve.solved).toBe(true);
      }
    }
  });

  it('keeps a diagonal cut on a slab worth two triangle gaps', () => {
    const tri = makeShape([vec(0, 0), vec(1, 0), vec(1, 1)]);
    expect(shapeArea(tri)).toBeCloseTo(0.5, 9);
  });
});
