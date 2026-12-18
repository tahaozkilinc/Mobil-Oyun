import { describe, expect, it } from 'vitest';
import { rectShape } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';
import { BENCH_CAPACITY, LevelSession } from '../../../src/game/LevelSession';
import type { SessionEvent } from '../../../src/game/LevelSession';
import { slab, slot, testLevel } from './fixtures';

const types = (events: readonly SessionEvent[]): string[] => events.map((e) => e.type);

function horizontalCut(session: LevelSession, pieceId: string, y: number) {
  const cut = session.interpret(pieceId, 'glassCutter', [vec(-0.2, y), vec(1.2, y)]);
  if (!cut) throw new Error('gesture not understood');
  return session.cut(pieceId, cut, 'glassCutter');
}

describe('LevelSession', () => {
  it('fills the bench up to its capacity at start', () => {
    const session = new LevelSession(
      testLevel(
        [slot('a', rectShape(0, 0, 1, 1))],
        Array.from({ length: 6 }, (_, i) => slab(`b${i}`)),
      ),
    );
    const events = session.start();
    expect(events.filter((e) => e.type === 'slabArrived')).toHaveLength(BENCH_CAPACITY);
    expect(session.queueCount).toBe(6 - BENCH_CAPACITY);
  });

  it('cuts a slab, places the matching part perfectly and completes the level', () => {
    const session = new LevelSession(testLevel([slot('a', rectShape(2, 2, 1, 0.375))], [slab('b0')]));
    session.start();
    const result = horizontalCut(session, session.bench[0].id, 0.37);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const placed = result.events.find((e) => e.type === 'placed');
    expect(placed && placed.type === 'placed' && placed.grade).toBe('perfect');
    expect(types(result.events)).toContain('completed');
    expect(session.complete).toBe(true);
    expect(session.stats().cuts).toBe(1);
  });

  it('places a whole tile when tapped', () => {
    const session = new LevelSession(testLevel([slot('a', rectShape(1, 1, 1, 1))], [slab('b0')]));
    session.start();
    const events = session.place(session.bench[0].id);
    expect(types(events)).toEqual(['placed', 'completed']);
  });

  it('reports a near miss and keeps the piece on the bench', () => {
    const session = new LevelSession(
      testLevel([slot('a', rectShape(0, 0, 1, 0.5)), slot('b', rectShape(2, 0, 1, 1))], [slab('b0')]),
    );
    session.start();
    const result = horizontalCut(session, session.bench[0].id, 0.62);
    expect(result.ok && types(result.events)).toContain('nearMiss');
    expect(session.openSlots.map((s) => s.id)).toContain('a');
  });

  it('spends one cut from the slab budget per cut and refuses when it runs out', () => {
    const session = new LevelSession(
      testLevel(
        [slot('a', rectShape(0, 0, 1, 0.125)), slot('b', rectShape(0, 3, 1, 1))],
        [slab('b0', { cutBudget: 1 }), slab('b1')],
      ),
    );
    session.start();
    const first = session.bench[0].id;
    expect(horizontalCut(session, first, 0.5).ok).toBe(true);
    const offcut = session.bench.find((p) => p.slabId === 'b0');
    expect(offcut).toBeDefined();
    expect(session.canCut(offcut!.id)).toBe('noCuts');
    expect(session.addCuts(offcut!.id, 2)).toBe(true);
    expect(session.canCut(offcut!.id)).toBeNull();
  });

  it('refuses to cut glass', () => {
    const session = new LevelSession(
      testLevel(
        [slot('a', rectShape(0, 0, 1, 1), { material: 'glass' })],
        [slab('g', { material: 'glass', cutBudget: 0 })],
      ),
    );
    session.start();
    const cut = session.interpret(session.bench[0].id, 'glassCutter', [vec(0.5, -1), vec(0.5, 2)])!;
    expect(session.cut(session.bench[0].id, cut)).toEqual({ ok: false, reason: 'glass' });
  });

  it('only matches slots of the same thickness', () => {
    const session = new LevelSession(
      testLevel(
        [slot('a', rectShape(0, 0, 1, 1), { thickness: 'thick' })],
        [slab('b0'), slab('t0', { thickness: 'thick' })],
      ),
    );
    session.start();
    const thin = session.bench.find((p) => p.thickness === 'standard')!;
    const thinEvents = session.place(thin.id);
    expect(types(thinEvents)).not.toContain('placed');
    expect(thinEvents.some((e) => e.type === 'scrapped' && e.reason === 'unneeded')).toBe(true);
    const thick = session.bench.find((p) => p.thickness === 'thick')!;
    expect(types(session.place(thick.id))).toContain('placed');
  });

  it('honours locked orientation for patterned slots', () => {
    const level = testLevel(
      [slot('a', rectShape(0, 0, 0.375, 1), { rotations: [0] })],
      [slab('b0', { patterned: true })],
    );
    const session = new LevelSession(level);
    session.start();
    const result = horizontalCut(session, session.bench[0].id, 0.375);
    expect(result.ok && types(result.events)).not.toContain('placed');
  });

  it('blocks the slot the cat sits on', () => {
    const session = new LevelSession(testLevel([slot('a', rectShape(0, 0, 1, 1))], [slab('b0')]));
    session.start();
    session.setBlockedSlot('a');
    expect(types(session.place(session.bench[0].id))).toEqual(['blocked']);
    session.setBlockedSlot(null);
    expect(types(session.place(session.bench[0].id))).toContain('placed');
  });

  it('throws away offcuts that can no longer fit anything', () => {
    const session = new LevelSession(
      testLevel(
        [slot('a', rectShape(0, 0, 1, 0.75)), slot('b', rectShape(2, 2, 1, 1))],
        [slab('b0'), slab('b1')],
      ),
    );
    session.start();
    const result = horizontalCut(session, session.bench[0].id, 0.75);
    expect(result.ok && result.events.some((e) => e.type === 'scrapped' && e.reason === 'useless')).toBe(
      true,
    );
  });

  it('detects running out of material and recovers with a spare slab', () => {
    const session = new LevelSession(testLevel([slot('a', rectShape(0, 0, 1, 1))], [slab('b0')]));
    session.start();
    const events = session.discard(session.bench[0].id);
    expect(types(events)).toContain('outOfMaterial');
    expect(session.canRestoreScrap).toBe(true);
    session.addSpareSlab();
    expect(session.outOfMaterial).toBe(false);
  });

  it('keeps clones independent', () => {
    const session = new LevelSession(testLevel([slot('a', rectShape(0, 0, 1, 1))], [slab('b0')]));
    session.start();
    const clone = session.clone();
    clone.place(clone.bench[0].id);
    expect(clone.complete).toBe(true);
    expect(session.complete).toBe(false);
    expect(session.bench).toHaveLength(1);
  });

  it('counts waste from consumed slabs only', () => {
    const session = new LevelSession(
      testLevel([slot('a', rectShape(0, 0, 1, 0.5))], [slab('b0'), slab('b1')]),
    );
    session.start();
    horizontalCut(session, session.bench[0].id, 0.5);
    const stats = session.stats();
    expect(stats.consumedArea).toBe(1);
    expect(stats.placedArea).toBeCloseTo(0.5, 9);
  });
});
