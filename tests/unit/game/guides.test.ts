import { describe, expect, it } from 'vitest';
import { isOversize, placementGrade } from '../../../src/geometry/fit';
import { makeShape, rectShape } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';
import { cutGap, nearestGuide, pathMiddle, sameCut } from '../../../src/game/guides';
import { LevelSession } from '../../../src/game/LevelSession';
import { guideItemsFor } from '../../../src/levels/solver';
import { slab, slot, testLevel } from './fixtures';

const octagon = (x: number, y: number, c: number) =>
  makeShape([
    vec(x + c, y),
    vec(x + 1 - c, y),
    vec(x + 1, y + c),
    vec(x + 1, y + 1 - c),
    vec(x + 1 - c, y + 1),
    vec(x + c, y + 1),
    vec(x, y + 1 - c),
    vec(x, y + c),
  ]);

function started(shape = rectShape(2, 2, 1, 0.375)): { session: LevelSession; id: string } {
  const session = new LevelSession(testLevel([slot('a', shape)], [slab('b0', { cutBudget: 6 })]));
  session.start();
  return { session, id: session.bench[0].id };
}

describe('smart magnet guides', () => {
  it('lists the clean cut that frees a gap from the piece', () => {
    const { session, id } = started();
    const guides = guideItemsFor(session, id);
    expect(guides.length).toBeGreaterThan(0);
    const cut = session.interpret(id, 'glassCutter', guides[0].samples);
    expect(cut).not.toBeNull();
    // A rough stroke a little off the line snaps onto the guide.
    const rough = session.interpret(id, 'glassCutter', [vec(-0.2, 0.33), vec(1.2, 0.41)]);
    expect(rough && cut && cutGap(rough, cut)).toBeLessThan(0.08);
    const guide = rough && cut ? nearestGuide(rough, [{ slotId: 'a', cut }], 0.08) : null;
    expect(guide?.slotId).toBe('a');
    const other = session.interpret(id, 'glassCutter', [vec(-0.2, 0.75), vec(1.2, 0.75)]);
    expect(other && cut && sameCut(other, cut)).toBe(false);
    expect(cut && sameCut(cut, cut)).toBe(true);
  });

  it('does not snap when the stroke is far from every guide or the magnet is off', () => {
    const { session, id } = started();
    const guides = guideItemsFor(session, id).flatMap((g) => {
      const cut = session.interpret(id, 'glassCutter', g.samples);
      return cut ? [{ slotId: g.slotId, cut }] : [];
    });
    const far = session.interpret(id, 'glassCutter', [vec(-0.2, 0.75), vec(1.2, 0.75)]);
    expect(far && nearestGuide(far, guides, 0.08)).toBeNull();
    expect(far && nearestGuide(far, guides, 0)).toBeNull();
  });

  it('finds the middle of a path', () => {
    expect(pathMiddle([vec(0, 0), vec(2, 0)])).toEqual(vec(1, 0));
    expect(pathMiddle([vec(0, 0), vec(1, 0), vec(1, 1)])).toEqual(vec(1, 0));
  });
});

describe('oversize pieces', () => {
  it('keeps a piece that still sticks out of its gap on the bench, without a near-miss show', () => {
    const { session, id } = started(octagon(1, 1, 0.25));
    // Two of the four corners: the piece covers the octagon but is still too big for it.
    const first = session.interpret(id, 'glassCutter', [vec(0.55, -0.2), vec(1.2, 0.45)]);
    expect(first).not.toBeNull();
    if (!first) return;
    const r1 = session.cut(id, first, 'glassCutter');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.events.some((e) => e.type === 'placed' || e.type === 'nearMiss')).toBe(false);
    const fit = session.previewPlace(session.bench[0].id);
    expect(fit && isOversize(fit)).toBe(true);
    expect(fit && placementGrade(fit)).toBeNull();
  });

  it('grades a slightly small piece as good and an exact one as perfect', () => {
    expect(placementGrade({ coverage: 0.94, precision: 1, score: 0.94 })).toBe('good');
    expect(placementGrade({ coverage: 1, precision: 0.94, score: 0.94 })).toBeNull();
    expect(placementGrade({ coverage: 1, precision: 0.99, score: 0.99 })).toBe('perfect');
  });
});
