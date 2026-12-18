import { describe, expect, it } from 'vitest';
import { boundsOf } from '../../../src/geometry/bounds';
import { campaignParams } from '../../../src/levels/campaign';
import { extractCells } from '../../../src/levels/cells';
import { generateLevel, isGenerated } from '../../../src/levels/generator';
import { buildRoom } from '../../../src/levels/rooms';
import { Rng } from '../../../src/levels/rng';

const jointDistance = (v: number, origin: number): number => {
  const f = (((v - origin) % 1) + 1) % 1;
  return Math.min(f, 1 - f);
};

describe('rooms with wall columns (beams)', () => {
  it('builds columns into the walls, each straddling a tile joint', () => {
    let notched = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const room = buildRoom('beams', new Rng(seed), { width: 4, depth: 4 });
      expect(room.obstacles.length).toBeGreaterThan(0);
      for (const o of room.obstacles) {
        expect(o.kind).toBe('beam');
        const b = boundsOf(o.shape.outer);
        const touchesWall = b.minX <= 1e-9 || b.maxX >= 4 - 1e-9 || b.maxY >= 4 - 1e-9;
        expect(touchesWall).toBe(true);
        // Never on the open front wall, where a column would hide the tiles behind it.
        expect(b.minY).toBeGreaterThan(0.5);
        // Its faces stay clear of tile joints so the tiles beside it get a real notch.
        for (const x of [b.minX, b.maxX]) {
          if (x > 1e-9 && x < 4 - 1e-9)
            expect(jointDistance(x, room.gridOrigin.x)).toBeGreaterThanOrEqual(1 / 8);
        }
        for (const y of [b.minY, b.maxY]) {
          if (y < 4 - 1e-9) expect(jointDistance(y, room.gridOrigin.y)).toBeGreaterThanOrEqual(1 / 8);
        }
      }
      notched += extractCells(room).filter((c) => c.tool === 'wetSaw').length;
    }
    expect(notched).toBeGreaterThan(20);
  });

  it('introduces the wet saw in house 3 with a beam room that needs an L notch', () => {
    const params = campaignParams(12);
    expect(params.introduces).toBe('wetSaw');
    expect(params.archetype).toBe('beams');
    const result = generateLevel(params);
    expect(isGenerated(result)).toBe(true);
    if (!isGenerated(result)) return;
    expect(result.level.room.obstacles.some((o) => o.kind === 'beam')).toBe(true);
    expect(result.level.slots.some((s) => s.tool === 'wetSaw')).toBe(true);
    expect(result.solve.solved).toBe(true);
  });
});
