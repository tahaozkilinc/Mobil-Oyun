import type { LocalePreference } from '../i18n';
import type { ToolId } from '../levels/types';
import type { KeyValueStore } from '../services/storage';
import type { PatternId } from './patterns';
import { DEFAULT_PATTERN, isPatternId } from './patterns';

/**
 * Versioned, backward-compatible save. Every load runs the stored data through the migrations up
 * to SAVE_VERSION and then through `normalize`, which fills missing fields with defaults and drops
 * values of the wrong type, so a damaged or old save never crashes the game.
 */

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'fayans-ustasi.save';
const BACKUP_KEY = `${SAVE_KEY}.bak`;
const LEADERBOARD_SIZE = 10;

export type AssistLevel = 'strong' | 'normal' | 'off';

export interface Settings {
  sound: boolean;
  music: boolean;
  /** 0..1, used while sound is on. */
  soundVolume: number;
  /** 0..1, used while music is on. */
  musicVolume: number;
  haptics: boolean;
  reduceMotion: boolean;
  colorblind: boolean;
  assist: AssistLevel;
  locale: LocalePreference;
}

export interface LevelRecord {
  stars: 1 | 2 | 3;
  /** Best composite score 0..1. */
  best: number;
}

export interface QuestState {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface QuestBoard {
  /** Day (YYYY-MM-DD) or ISO week (YYYY-Www) the board belongs to. */
  period: string;
  quests: QuestState[];
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  streak: number;
  date: string;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  createdAt: number;
  coins: number;
  /** Highest campaign level index the player may start. */
  unlocked: number;
  levels: Record<string, LevelRecord>;
  /** Intro cards (mechanics, tools) already shown. */
  seenIntros: string[];
  /** Tools whose unlock ceremony has been shown. */
  toolsCelebrated: ToolId[];
  hints: number;
  patterns: PatternId[];
  /** The player's own little house: room key -> pattern. */
  home: Record<string, PatternId>;
  daily: { lastClaim: string | null; day: number };
  dailyQuests: QuestBoard;
  weeklyQuests: QuestBoard;
  workshop: { bestStreak: number; bestScore: number; leaderboard: LeaderboardEntry[]; playerName: string };
  stats: { cuts: number; perfects: number; levelsCompleted: number; playSeconds: number };
  purchases: { removeAds: boolean; starterPack: boolean; packs: string[] };
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: true,
  soundVolume: 0.8,
  musicVolume: 0.6,
  haptics: true,
  reduceMotion: false,
  colorblind: false,
  assist: 'normal',
  locale: 'auto',
};

export function defaultSave(now = Date.now()): SaveData {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    coins: 0,
    unlocked: 0,
    levels: {},
    seenIntros: [],
    toolsCelebrated: ['glassCutter'],
    hints: 5,
    patterns: [DEFAULT_PATTERN, 'cobalt'],
    home: {},
    daily: { lastClaim: null, day: 0 },
    dailyQuests: { period: '', quests: [] },
    weeklyQuests: { period: '', quests: [] },
    workshop: { bestStreak: 0, bestScore: 0, leaderboard: [], playerName: '' },
    stats: { cuts: 0, perfects: 0, levelsCompleted: 0, playSeconds: 0 },
    purchases: { removeAds: false, starterPack: false, packs: [] },
    settings: { ...DEFAULT_SETTINGS },
  };
}

// ---- Validation helpers ----------------------------------------------------------------------

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Math.round(num(v, fallback, min, max));
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback: string, maxLength = 64): string =>
  typeof v === 'string' ? v.slice(0, maxLength) : fallback;
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;

const TOOL_IDS: readonly ToolId[] = ['glassCutter', 'wetSaw', 'grinder', 'laser'];

function normalizeQuests(v: unknown): QuestBoard {
  if (!isRecord(v)) return { period: '', quests: [] };
  const quests = Array.isArray(v.quests)
    ? v.quests.filter(isRecord).map((q) => ({
        id: str(q.id, ''),
        progress: int(q.progress, 0),
        claimed: bool(q.claimed, false),
      }))
    : [];
  return { period: str(v.period, ''), quests: quests.filter((q) => q.id !== '') };
}

/** Coerces anything into a valid SaveData, keeping every field that is still meaningful. */
export function normalize(raw: unknown, now = Date.now()): SaveData {
  const base = defaultSave(now);
  if (!isRecord(raw)) return base;
  const levels: Record<string, LevelRecord> = {};
  if (isRecord(raw.levels)) {
    for (const [k, v] of Object.entries(raw.levels)) {
      if (!/^\d+$/.test(k) || !isRecord(v)) continue;
      const stars = int(v.stars, 0, 0, 3);
      if (stars < 1) continue;
      levels[k] = { stars: stars as 1 | 2 | 3, best: num(v.best, 0, 0, 1) };
    }
  }
  const settings = isRecord(raw.settings) ? raw.settings : {};
  const daily = isRecord(raw.daily) ? raw.daily : {};
  const workshop = isRecord(raw.workshop) ? raw.workshop : {};
  const stats = isRecord(raw.stats) ? raw.stats : {};
  const purchases = isRecord(raw.purchases) ? raw.purchases : {};
  const patterns = strings(raw.patterns).filter(isPatternId);
  const home: Record<string, PatternId> = {};
  if (isRecord(raw.home)) {
    for (const [k, v] of Object.entries(raw.home)) if (isPatternId(v)) home[k] = v;
  }
  const leaderboard = Array.isArray(workshop.leaderboard)
    ? workshop.leaderboard
        .filter(isRecord)
        .map((e) => ({
          name: str(e.name, '', 16),
          score: int(e.score, 0),
          streak: int(e.streak, 0),
          date: str(e.date, '', 10),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, LEADERBOARD_SIZE)
    : [];
  return {
    version: SAVE_VERSION,
    createdAt: int(raw.createdAt, now),
    coins: int(raw.coins, 0),
    unlocked: int(raw.unlocked, 0),
    levels,
    seenIntros: [...new Set(strings(raw.seenIntros))],
    toolsCelebrated: [
      ...new Set([
        'glassCutter' as ToolId,
        ...strings(raw.toolsCelebrated).filter((t): t is ToolId => TOOL_IDS.includes(t as ToolId)),
      ]),
    ],
    hints: int(raw.hints, base.hints, 0, 999),
    patterns: [...new Set([...base.patterns, ...patterns])],
    home,
    daily: {
      lastClaim: typeof daily.lastClaim === 'string' ? daily.lastClaim.slice(0, 10) : null,
      day: int(daily.day, 0, 0, 10000),
    },
    dailyQuests: normalizeQuests(raw.dailyQuests),
    weeklyQuests: normalizeQuests(raw.weeklyQuests),
    workshop: {
      bestStreak: int(workshop.bestStreak, 0),
      bestScore: int(workshop.bestScore, 0),
      leaderboard,
      playerName: str(workshop.playerName, '', 16),
    },
    stats: {
      cuts: int(stats.cuts, 0),
      perfects: int(stats.perfects, 0),
      levelsCompleted: int(stats.levelsCompleted, 0),
      playSeconds: int(stats.playSeconds, 0),
    },
    purchases: {
      removeAds: bool(purchases.removeAds, false),
      starterPack: bool(purchases.starterPack, false),
      packs: [...new Set(strings(purchases.packs))],
    },
    settings: {
      sound: bool(settings.sound, DEFAULT_SETTINGS.sound),
      music: bool(settings.music, DEFAULT_SETTINGS.music),
      soundVolume: num(settings.soundVolume, DEFAULT_SETTINGS.soundVolume, 0, 1),
      musicVolume: num(settings.musicVolume, DEFAULT_SETTINGS.musicVolume, 0, 1),
      haptics: bool(settings.haptics, DEFAULT_SETTINGS.haptics),
      reduceMotion: bool(settings.reduceMotion, DEFAULT_SETTINGS.reduceMotion),
      colorblind: bool(settings.colorblind, DEFAULT_SETTINGS.colorblind),
      assist: oneOf(settings.assist, ['strong', 'normal', 'off'] as const, DEFAULT_SETTINGS.assist),
      locale: oneOf(settings.locale, ['auto', 'tr', 'en'] as const, DEFAULT_SETTINGS.locale),
    },
  };
}

/**
 * Step migrations: MIGRATIONS[n] turns a version-n save into version n+1. Version 0 is the
 * prototype layout ({ coins, level, stars: { [index]: n }, sound }) kept as a worked example.
 */
const MIGRATIONS: Readonly<Record<number, (data: Raw) => Raw>> = {
  0: (old) => {
    const levels: Record<string, { stars: number; best: number }> = {};
    if (isRecord(old.stars)) {
      for (const [k, v] of Object.entries(old.stars)) {
        if (typeof v === 'number') levels[k] = { stars: v, best: v / 3 };
      }
    }
    return {
      version: 1,
      coins: old.coins,
      unlocked: old.level,
      levels,
      settings: { sound: old.sound, music: old.sound },
    };
  },
};

export function migrate(raw: unknown, now = Date.now()): SaveData {
  if (!isRecord(raw)) return defaultSave(now);
  let data: Raw = raw;
  let version = int(data.version, 0, 0, SAVE_VERSION);
  // Saves from a newer build are read as best we can rather than wiped.
  if (typeof raw.version === 'number' && raw.version > SAVE_VERSION) version = SAVE_VERSION;
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    data = step ? step(data) : data;
    version++;
  }
  return normalize(data, now);
}

export function parseSave(text: string | null, now = Date.now()): SaveData | null {
  if (text === null) return null;
  try {
    return migrate(JSON.parse(text) as unknown, now);
  } catch {
    return null;
  }
}

export function addLeaderboardEntry(data: SaveData, entry: LeaderboardEntry): number {
  const board = [...data.workshop.leaderboard, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, LEADERBOARD_SIZE);
  data.workshop.leaderboard = board;
  return board.indexOf(entry);
}

/** Loads, holds and persists the save. Writes are debounced and keep one backup copy. */
export class SaveManager {
  private current: SaveData;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastWritten: string | null = null;
  private readonly listeners = new Set<(data: SaveData) => void>();

  private constructor(
    private readonly store: KeyValueStore,
    data: SaveData,
  ) {
    this.current = data;
  }

  static async load(store: KeyValueStore): Promise<SaveManager> {
    const main = parseSave(await store.get(SAVE_KEY));
    const data = main ?? parseSave(await store.get(BACKUP_KEY)) ?? defaultSave();
    const manager = new SaveManager(store, data);
    manager.lastWritten = await store.get(SAVE_KEY);
    return manager;
  }

  get data(): Readonly<SaveData> {
    return this.current;
  }

  onChange(fn: (data: SaveData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Applies a change, notifies listeners, schedules a write and returns what `mutate` returned. */
  update<T>(mutate: (data: SaveData) => T): T {
    const result = mutate(this.current);
    for (const fn of this.listeners) fn(this.current);
    this.schedule();
    return result;
  }

  async flush(): Promise<boolean> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const text = JSON.stringify(this.current);
    if (text === this.lastWritten) return true;
    if (this.lastWritten) await this.store.set(BACKUP_KEY, this.lastWritten);
    const ok = await this.store.set(SAVE_KEY, text);
    if (ok) this.lastWritten = text;
    return ok;
  }

  async reset(): Promise<void> {
    const settings = this.current.settings;
    this.current = defaultSave();
    this.current.settings = settings;
    for (const fn of this.listeners) fn(this.current);
    await this.flush();
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), 400);
  }
}
