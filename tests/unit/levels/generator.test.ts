import { describe, expect, it } from 'vitest';
import { shapeArea } from '../../../src/geometry/shape';
import { CAMPAIGN_LENGTH, campaignParams, difficultyCap } from '../../../src/levels/campaign';
import { generateLevel, isGenerated } from '../../../src/levels/generator';
import { deserializeLevel, serializeLevel } from '../../../src/levels/serialize';
import { solveLevel } from '../../../src/levels/solver';
import { Rng } from '../../../src/levels/rng';

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
});

describe('campaign plan', () => {
  it('ramps difficulty smoothly and keeps the first house plain', () => {
    for (let i = 1; i < CAMPAIGN_LENGTH; i++) {
      expect(difficultyCap(i, false, false)).toBeGreaterThanOrEqual(difficultyCap(i - 1, false, false));
    }
    for (let i = 0; i < 6; i++) {
      const p = campaignParams(i);
      expect(p.tiling).toBe('square');
      expect(p.slotCount).toBeLessThanOrEqual(3);
      expect(p.mechanics).toEqual([]);
    }
  });

  it('has 150 levels with the right tool progression', () => {
    expect(CAMPAIGN_LENGTH).toBe(150);
    expect(campaignParams(0).tools).toEqual(['glassCutter']);
    expect(campaignParams(119).tools).toEqual(['glassCutter', 'wetSaw', 'grinder', 'laser']);
    const intros = Array.from({ length: CAMPAIGN_LENGTH }, (_, i) => campaignParams(i).introduces).filter(
      Boolean,
    );
    expect(new Set(intros)).toEqual(
      new Set([
        'cutLimit',
        'pattern',
        'wetSaw',
        'thickness',
        'broken',
        'grinder',
        'glass',
        'cat',
        'laser',
        'diagonal',
        'octagon',
        'cabochon',
      ]),
    );
  });

  it('puts a breather after every four levels', () => {
    for (let i = 0; i < CAMPAIGN_LENGTH; i++) expect(campaignParams(i).breather).toBe(i % 5 === 4);
  });
});

describe('generator', () => {
  it('produces the same level for the same params', () => {
    const a = generateLevel(campaignParams(7));
    const b = generateLevel(campaignParams(7));
    expect(isGenerated(a) && isGenerated(b)).toBe(true);
    if (isGenerated(a) && isGenerated(b)) expect(serializeLevel(a.level)).toEqual(serializeLevel(b.level));
  });

  it('only creates slots the level tools can cut, and enough material', () => {
    for (const index of [3, 26, 40, 66, 100]) {
      const result = generateLevel(campaignParams(index));
      expect(isGenerated(result)).toBe(true);
      if (!isGenerated(result)) continue;
      const { level } = result;
      for (const slot of level.slots) expect(level.tools).toContain(slot.tool);
      const slotArea = level.slots.reduce((s, slot) => s + shapeArea(slot.shape), 0);
      const slabArea = level.slabs.reduce((s, slab) => s + shapeArea(slab.shape), 0);
      expect(slabArea).toBeGreaterThanOrEqual(slotArea);
      expect(result.solve.solved).toBe(true);
    }
  });

  it('round-trips levels through JSON and stays solvable', () => {
    const result = generateLevel(campaignParams(45));
    expect(isGenerated(result)).toBe(true);
    if (!isGenerated(result)) return;
    const restored = deserializeLevel(JSON.parse(JSON.stringify(serializeLevel(result.level))));
    expect(restored.slots).toHaveLength(result.level.slots.length);
    expect(solveLevel(restored).solved).toBe(true);
  });
});
