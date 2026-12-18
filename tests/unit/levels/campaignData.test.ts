import { describe, expect, it } from 'vitest';
import data from '../../../src/levels/data/campaign.json';
import { deserializeLevel } from '../../../src/levels/serialize';
import { solveLevel } from '../../../src/levels/solver';

const levels = (data as { levels: unknown[] }).levels.map(deserializeLevel);

describe('shipped campaign', () => {
  it('contains 150 ordered levels', () => {
    expect(levels).toHaveLength(150);
    levels.forEach((l, i) => expect(l.index).toBe(i));
  });

  it('gives every level at least one slot and one slab, with budgets set', () => {
    for (const level of levels) {
      expect(level.slots.length).toBeGreaterThan(0);
      expect(level.slabs.length).toBeGreaterThan(0);
      for (const slab of level.slabs) expect(slab.cutBudget).toBeLessThan(99);
    }
  });

  it('is solvable within cut budgets (sampled)', () => {
    for (const level of levels.filter((_, i) => i % 12 === 0)) expect(solveLevel(level).solved).toBe(true);
  });
});
