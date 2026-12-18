import { describe, expect, it } from 'vitest';
import { dayKey, weekKey } from '../../../src/meta/calendar';
import { claimDaily, dailyStatus, DAILY_GIFTS } from '../../../src/meta/daily';
import {
  claimableQuests,
  claimQuest,
  questById,
  recordQuestProgress,
  refreshQuestBoards,
} from '../../../src/meta/quests';
import { defaultSave } from '../../../src/meta/save';
import { advanceRun, newRun, sourceLevel, workshopParams } from '../../../src/meta/workshop';

const at = (y: number, m: number, d: number): Date => new Date(y, m - 1, d, 12, 0, 0);

describe('calendar keys', () => {
  it('formats local days and ISO weeks', () => {
    expect(dayKey(at(2026, 3, 7))).toBe('2026-03-07');
    expect(weekKey(at(2026, 1, 1))).toBe('2026-W01');
    expect(weekKey(at(2027, 1, 1))).toBe('2026-W53');
    expect(weekKey(at(2026, 12, 28))).toBe('2026-W53');
  });
});

describe('daily gift', () => {
  it('pays once per day and walks the seven-day cycle', () => {
    const data = defaultSave(0);
    const first = claimDaily(data, at(2026, 5, 1));
    expect(first).toEqual(DAILY_GIFTS[0]);
    expect(claimDaily(data, at(2026, 5, 1))).toBeNull();
    expect(dailyStatus(data, at(2026, 5, 1)).available).toBe(false);
    expect(data.coins).toBe(DAILY_GIFTS[0].coins);
  });

  it('never resets the cycle after a missed day', () => {
    const data = defaultSave(0);
    claimDaily(data, at(2026, 5, 1));
    claimDaily(data, at(2026, 5, 2));
    const status = dailyStatus(data, at(2026, 5, 9));
    expect(status.available).toBe(true);
    expect(status.slot).toBe(2);
  });

  it('wraps around after the seventh gift', () => {
    const data = defaultSave(0);
    for (let d = 1; d <= DAILY_GIFTS.length; d++) claimDaily(data, at(2026, 6, d));
    expect(dailyStatus(data, at(2026, 6, 20)).slot).toBe(0);
    expect(data.hints).toBe(3 + DAILY_GIFTS.reduce((s, g) => s + g.hints, 0));
  });
});

describe('quests', () => {
  it('builds fresh boards per day and week and keeps them stable', () => {
    const data = defaultSave(0);
    expect(refreshQuestBoards(data, at(2026, 4, 2), false)).toBe(true);
    expect(data.dailyQuests.quests).toHaveLength(3);
    expect(data.weeklyQuests.quests).toHaveLength(2);
    const ids = data.dailyQuests.quests.map((q) => q.id);
    expect(refreshQuestBoards(data, at(2026, 4, 2), false)).toBe(false);
    expect(data.dailyQuests.quests.map((q) => q.id)).toEqual(ids);
    for (const q of [...data.dailyQuests.quests, ...data.weeklyQuests.quests]) {
      expect(questById(q.id)?.kind).not.toBe('workshop');
    }
  });

  it('adds progress, completes and pays exactly once', () => {
    const data = defaultSave(0);
    data.dailyQuests = { period: 'x', quests: [{ id: 'd.levels', progress: 0, claimed: false }] };
    data.weeklyQuests = { period: 'y', quests: [{ id: 'w.cuts', progress: 0, claimed: false }] };
    expect(recordQuestProgress(data, { levels: 2, cuts: 50 })).toEqual([]);
    expect(claimQuest(data, 'd.levels')).toBe(0);
    const done = recordQuestProgress(data, { levels: 5 });
    expect(done.map((q) => q.id)).toEqual(['d.levels']);
    expect(data.dailyQuests.quests[0].progress).toBe(3);
    expect(claimableQuests(data)).toBe(1);
    expect(claimQuest(data, 'd.levels')).toBe(40);
    expect(claimQuest(data, 'd.levels')).toBe(0);
    expect(data.coins).toBe(40);
  });

  it('treats streak quests as a best value, not a sum', () => {
    const data = defaultSave(0);
    data.dailyQuests = { period: 'x', quests: [{ id: 'd.combo', progress: 0, claimed: false }] };
    recordQuestProgress(data, { combo: 2 });
    recordQuestProgress(data, { combo: 3 });
    expect(data.dailyQuests.quests[0].progress).toBe(3);
    expect(recordQuestProgress(data, { combo: 4 })).toHaveLength(1);
  });
});

describe('workshop run', () => {
  it('borrows rules from unlocked levels only and ramps up', () => {
    let run = newRun(42);
    const sources: number[] = [];
    for (let i = 0; i < 12; i++) {
      sources.push(sourceLevel(run, 30));
      run = advanceRun(run, { points: 9, stars: 3 }).run;
    }
    expect(Math.max(...sources)).toBeLessThanOrEqual(30);
    expect(sources[3]).toBeGreaterThan(sources[0]);
    expect(sources[4]).toBeLessThan(sources[3]);
  });

  it('keeps the streak on two stars and ends the run on one', () => {
    const run = newRun(7);
    const a = advanceRun(run, { points: 6, stars: 2 });
    expect(a.continues).toBe(true);
    expect(a.run.streak).toBe(1);
    const b = advanceRun(a.run, { points: 6, stars: 2 });
    expect(b.gained).toBeGreaterThan(a.gained);
    const c = advanceRun(b.run, { points: 2, stars: 1 });
    expect(c.continues).toBe(false);
    expect(c.run.score).toBe(a.gained + b.gained + c.gained);
  });

  it('gives every room its own id and seed', () => {
    const run = newRun(5);
    const p1 = workshopParams(run, 40);
    const p2 = workshopParams(advanceRun(run, { points: 6, stars: 3 }).run, 40);
    expect(p1.id).not.toBe(p2.id);
    expect(p1.seed).not.toBe(p2.seed);
    expect(p1.introduces).toBeNull();
  });
});
