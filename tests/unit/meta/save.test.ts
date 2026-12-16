import { describe, expect, it } from 'vitest';
import {
  SAVE_KEY,
  SAVE_VERSION,
  SaveManager,
  addLeaderboardEntry,
  defaultSave,
  migrate,
  normalize,
  parseSave,
} from '../../../src/meta/save';
import { MemoryStore } from '../../../src/services/storage';

describe('save migration', () => {
  it('migrates the version 0 prototype layout', () => {
    const v0 = { coins: 120, level: 7, stars: { '0': 3, '1': 2, '2': 1 }, sound: false };
    const data = migrate(v0, 1000);
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.coins).toBe(120);
    expect(data.unlocked).toBe(7);
    expect(data.levels['0']).toEqual({ stars: 3, best: 1 });
    expect(data.levels['1'].stars).toBe(2);
    expect(data.settings.sound).toBe(false);
    expect(data.settings.haptics).toBe(true);
  });

  it('gives older saves default volumes and clamps bad ones', () => {
    const old = normalize({ version: SAVE_VERSION, settings: { sound: true, music: false } });
    expect(old.settings.soundVolume).toBe(0.8);
    expect(old.settings.musicVolume).toBe(0.6);
    expect(old.settings.music).toBe(false);
    const bad = normalize({ version: SAVE_VERSION, settings: { soundVolume: 7, musicVolume: -1 } });
    expect(bad.settings.soundVolume).toBe(1);
    expect(bad.settings.musicVolume).toBe(0);
  });

  it('keeps a current save unchanged', () => {
    const save = defaultSave(5);
    save.coins = 42;
    save.levels['3'] = { stars: 2, best: 0.7 };
    save.patterns.push('kilim');
    expect(migrate(JSON.parse(JSON.stringify(save)) as unknown, 5)).toEqual(save);
  });

  it('repairs damaged fields instead of failing', () => {
    const data = normalize({
      version: 1,
      coins: -50,
      unlocked: 'lots',
      levels: { '2': { stars: 9, best: 4 }, abc: { stars: 3 }, '4': { stars: 0 } },
      patterns: ['kilim', 'not-a-pattern', 7],
      settings: { assist: 'turbo', locale: 'de', music: 'yes' },
    });
    expect(data.coins).toBe(0);
    expect(data.unlocked).toBe(0);
    expect(data.levels).toEqual({ '2': { stars: 3, best: 1 } });
    expect(data.patterns).toContain('kilim');
    expect(data.patterns).not.toContain('not-a-pattern');
    expect(data.settings.assist).toBe('normal');
    expect(data.settings.locale).toBe('auto');
    expect(data.settings.music).toBe(true);
  });

  it('reads saves from a newer build without wiping them', () => {
    const data = migrate({ version: 99, coins: 10, futureField: true });
    expect(data.coins).toBe(10);
  });

  it('returns null for unparseable text', () => {
    expect(parseSave('{broken')).toBeNull();
    expect(parseSave(null)).toBeNull();
    expect(parseSave('"just a string"')?.coins).toBe(0);
  });
});

describe('SaveManager', () => {
  it('persists updates and loads them back', async () => {
    const store = new MemoryStore();
    const a = await SaveManager.load(store);
    a.update((d) => (d.coins = 77));
    expect(await a.flush()).toBe(true);
    const b = await SaveManager.load(store);
    expect(b.data.coins).toBe(77);
  });

  it('falls back to the backup when the main save is corrupt', async () => {
    const store = new MemoryStore();
    const a = await SaveManager.load(store);
    a.update((d) => (d.coins = 5));
    await a.flush();
    a.update((d) => (d.coins = 9));
    await a.flush();
    await store.set(SAVE_KEY, '{oops');
    const b = await SaveManager.load(store);
    expect(b.data.coins).toBe(5);
  });

  it('keeps settings on reset', async () => {
    const store = new MemoryStore();
    const a = await SaveManager.load(store);
    a.update((d) => {
      d.coins = 100;
      d.settings.music = false;
    });
    await a.reset();
    expect(a.data.coins).toBe(0);
    expect(a.data.settings.music).toBe(false);
  });

  it('keeps the leaderboard sorted and capped', () => {
    const save = defaultSave();
    for (let i = 0; i < 14; i++)
      addLeaderboardEntry(save, { name: 'A', score: i * 10, streak: i, date: '2026-01-01' });
    expect(save.workshop.leaderboard).toHaveLength(10);
    expect(save.workshop.leaderboard[0].score).toBe(130);
    const rank = addLeaderboardEntry(save, { name: 'B', score: 1, streak: 0, date: '2026-01-01' });
    expect(rank).toBe(-1);
  });
});
