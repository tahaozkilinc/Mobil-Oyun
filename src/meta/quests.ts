import { dayKey, hashString, weekKey } from './calendar';
import type { QuestBoard, SaveData } from './save';

/**
 * Light daily and weekly goals. They only ever add coins; nothing expires with a penalty and an
 * unfinished board is simply replaced by the next day's (or week's) board.
 */

export type QuestKind = 'levels' | 'cuts' | 'perfects' | 'stars3' | 'combo' | 'workshop' | 'cleanLevel';
export type QuestScope = 'daily' | 'weekly';

export interface QuestDef {
  readonly id: string;
  readonly scope: QuestScope;
  readonly kind: QuestKind;
  readonly target: number;
  readonly coins: number;
}

export const QUESTS: readonly QuestDef[] = [
  { id: 'd.levels', scope: 'daily', kind: 'levels', target: 3, coins: 40 },
  { id: 'd.perfects', scope: 'daily', kind: 'perfects', target: 8, coins: 40 },
  { id: 'd.cuts', scope: 'daily', kind: 'cuts', target: 15, coins: 30 },
  { id: 'd.stars3', scope: 'daily', kind: 'stars3', target: 2, coins: 50 },
  { id: 'd.combo', scope: 'daily', kind: 'combo', target: 4, coins: 40 },
  { id: 'd.workshop', scope: 'daily', kind: 'workshop', target: 2, coins: 50 },
  { id: 'd.clean', scope: 'daily', kind: 'cleanLevel', target: 1, coins: 50 },
  { id: 'w.levels', scope: 'weekly', kind: 'levels', target: 20, coins: 250 },
  { id: 'w.perfects', scope: 'weekly', kind: 'perfects', target: 60, coins: 250 },
  { id: 'w.stars3', scope: 'weekly', kind: 'stars3', target: 10, coins: 300 },
  { id: 'w.workshop', scope: 'weekly', kind: 'workshop', target: 10, coins: 300 },
  { id: 'w.cuts', scope: 'weekly', kind: 'cuts', target: 120, coins: 200 },
];

export const DAILY_QUEST_COUNT = 3;
export const WEEKLY_QUEST_COUNT = 2;

export const questById = (id: string): QuestDef | undefined => QUESTS.find((q) => q.id === id);

/** What happened in one finished room, as far as the quests care. */
export interface QuestProgress {
  readonly levels?: number;
  readonly cuts?: number;
  readonly perfects?: number;
  readonly stars3?: number;
  /** Highest streak reached; combo quests keep the best value instead of adding up. */
  readonly combo?: number;
  readonly workshop?: number;
  readonly cleanLevel?: number;
}

function pickQuests(scope: QuestScope, period: string, count: number, workshopOpen: boolean): string[] {
  const pool = QUESTS.filter((q) => q.scope === scope && (workshopOpen || q.kind !== 'workshop'));
  const order = pool
    .map((q) => ({ id: q.id, key: hashString(`${period}:${q.id}`) }))
    .sort((a, b) => a.key - b.key);
  return order.slice(0, count).map((q) => q.id);
}

function freshBoard(scope: QuestScope, period: string, workshopOpen: boolean): QuestBoard {
  const count = scope === 'daily' ? DAILY_QUEST_COUNT : WEEKLY_QUEST_COUNT;
  return {
    period,
    quests: pickQuests(scope, period, count, workshopOpen).map((id) => ({ id, progress: 0, claimed: false })),
  };
}

/** Replaces boards that belong to an earlier day or week. Returns true when anything changed. */
export function refreshQuestBoards(data: SaveData, now: Date, workshopOpen: boolean): boolean {
  let changed = false;
  const today = dayKey(now);
  if (data.dailyQuests.period !== today) {
    data.dailyQuests = freshBoard('daily', today, workshopOpen);
    changed = true;
  }
  const week = weekKey(now);
  if (data.weeklyQuests.period !== week) {
    data.weeklyQuests = freshBoard('weekly', week, workshopOpen);
    changed = true;
  }
  return changed;
}

/** Adds a room's progress to both boards and returns the quests that just reached their target. */
export function recordQuestProgress(data: SaveData, progress: QuestProgress): QuestDef[] {
  const done: QuestDef[] = [];
  for (const board of [data.dailyQuests, data.weeklyQuests]) {
    for (const state of board.quests) {
      const def = questById(state.id);
      if (!def || state.claimed || state.progress >= def.target) continue;
      const value = progress[def.kind] ?? 0;
      if (value <= 0) continue;
      state.progress =
        def.kind === 'combo' ? Math.max(state.progress, value) : Math.min(def.target, state.progress + value);
      state.progress = Math.min(def.target, state.progress);
      if (state.progress >= def.target) done.push(def);
    }
  }
  return done;
}

/** Pays out a finished quest. Returns the coins added (0 when it cannot be claimed). */
export function claimQuest(data: SaveData, id: string): number {
  const def = questById(id);
  if (!def) return 0;
  const board = def.scope === 'daily' ? data.dailyQuests : data.weeklyQuests;
  const state = board.quests.find((q) => q.id === id);
  if (!state || state.claimed || state.progress < def.target) return 0;
  state.claimed = true;
  data.coins += def.coins;
  return def.coins;
}

/** Number of finished but unclaimed quests, for the home screen badge. */
export function claimableQuests(data: Pick<SaveData, 'dailyQuests' | 'weeklyQuests'>): number {
  let n = 0;
  for (const board of [data.dailyQuests, data.weeklyQuests]) {
    for (const state of board.quests) {
      const def = questById(state.id);
      if (def && !state.claimed && state.progress >= def.target) n++;
    }
  }
  return n;
}
