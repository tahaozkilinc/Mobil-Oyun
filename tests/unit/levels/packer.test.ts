import { describe, expect, it } from 'vitest';
import { packGuillotine } from '../../../src/levels/packer';

describe('packGuillotine', () => {
  it('shares one tile between strips that fit together', () => {
    const bins = packGuillotine(
      [
        { id: 'a', width: 1, height: 0.375, rotatable: true },
        { id: 'b', width: 1, height: 0.5, rotatable: true },
      ],
      1,
      1,
    );
    expect(bins).toHaveLength(1);
  });

  it('opens a new bin when items do not fit', () => {
    const bins = packGuillotine(
      [
        { id: 'a', width: 1, height: 0.75, rotatable: true },
        { id: 'b', width: 1, height: 0.5, rotatable: true },
      ],
      1,
      1,
    );
    expect(bins).toHaveLength(2);
  });

  it('rotates items to fit a long slab, unless they are locked', () => {
    const items = [
      { id: 'a', width: 0.5, height: 1, rotatable: true },
      { id: 'b', width: 0.5, height: 1, rotatable: true },
      { id: 'c', width: 1, height: 1, rotatable: true },
    ];
    expect(packGuillotine(items, 2, 1)).toHaveLength(1);
    const locked = [
      { id: 'a', width: 1, height: 0.5, rotatable: false },
      { id: 'b', width: 1, height: 0.5, rotatable: false },
    ];
    expect(packGuillotine(locked, 2, 1)).toHaveLength(1);
  });

  it('never overlaps items inside a bin', () => {
    const items = Array.from({ length: 9 }, (_, i) => ({
      id: String(i),
      width: 0.25 + (i % 3) * 0.25,
      height: 0.5,
      rotatable: true,
    }));
    for (const bin of packGuillotine(items, 2, 1)) {
      for (const a of bin.items) {
        expect(a.x + a.width).toBeLessThanOrEqual(2 + 1e-9);
        expect(a.y + a.height).toBeLessThanOrEqual(1 + 1e-9);
        for (const b of bin.items) {
          if (a === b) continue;
          const overlap =
            a.x < b.x + b.width - 1e-9 &&
            b.x < a.x + a.width - 1e-9 &&
            a.y < b.y + b.height - 1e-9 &&
            b.y < a.y + a.height - 1e-9;
          expect(overlap).toBe(false);
        }
      }
    }
  });
});
