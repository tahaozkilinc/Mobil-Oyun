import { describe, expect, it } from 'vitest';
import { computeResult } from '../../../src/game/scoring';

const base = { cuts: 4, consumedArea: 4, placedArea: 3.4, slotCount: 4 };
const perfect = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ slotId: `s${i}`, grade: 'perfect' as const, score: 1 }));
const good = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ slotId: `g${i}`, grade: 'good' as const, score: 0.95 }));

describe('computeResult', () => {
  it('gives three stars for a clean, perfect run at par', () => {
    const r = computeResult({ ...base, placements: perfect(4) }, { cuts: 4, waste: 0.15 });
    expect(r.stars).toBe(3);
    expect(r.perfectRatio).toBe(1);
    expect(r.coins).toBeGreaterThan(40);
  });

  it('drops to two stars when every fit is only good', () => {
    const r = computeResult({ ...base, placements: good(4) }, { cuts: 4, waste: 0.15 });
    expect(r.stars).toBe(2);
  });

  it('drops to one star with good fits, many cuts and a lot of waste', () => {
    const r = computeResult(
      { ...base, cuts: 12, consumedArea: 8, placedArea: 3.4, placements: good(4) },
      { cuts: 4, waste: 0.15 },
    );
    expect(r.stars).toBe(1);
  });

  it('treats zero-cut levels as efficient', () => {
    const r = computeResult(
      { placements: perfect(2), cuts: 0, consumedArea: 2, placedArea: 2, slotCount: 2 },
      { cuts: 0, waste: 0 },
    );
    expect(r.stars).toBe(3);
    expect(r.waste).toBe(0);
  });
});
