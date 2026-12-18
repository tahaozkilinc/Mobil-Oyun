import { houseOfLevel } from '../src/levels/campaign';
import type { SolveResult } from '../src/levels/solver';
import type { LevelDef } from '../src/levels/types';

export interface ReportRow {
  readonly level: LevelDef;
  readonly solve: SolveResult;
  readonly attempts?: number;
  readonly relaxed?: number;
  readonly failedAttempts?: number;
}

const pad = (v: string | number, n: number): string => String(v).padEnd(n);
const lpad = (v: string | number, n: number): string => String(v).padStart(n);

export function formatReport(title: string, rows: readonly ReportRow[]): string {
  const lines: string[] = [];
  lines.push(`Fayans Ustasi - ${title}`);
  lines.push(`Levels: ${rows.length}`);
  lines.push(`Solved by solver: ${rows.filter((r) => r.solve.solved).length} / ${rows.length}`);
  const discarded = rows.reduce((s, r) => s + (r.failedAttempts ?? 0), 0);
  if (rows.some((r) => r.failedAttempts !== undefined)) {
    lines.push(`Discarded candidate levels (unsolved or over the difficulty target): ${discarded}`);
    lines.push(`Levels generated from a relaxed plan: ${rows.filter((r) => (r.relaxed ?? 0) > 0).length}`);
  }
  lines.push('');
  lines.push(
    `${pad('id', 6)}${pad('hs', 4)}${pad('archetype', 11)}${pad('room', 12)}${pad('tools', 6)}${pad('mechanics', 26)}` +
      `${lpad('slots', 6)}${lpad('slabs', 6)}${lpad('par', 5)}${lpad('waste', 7)}${lpad('diff', 6)}${lpad('sec', 5)}${lpad('nodes', 6)}  solved`,
  );
  for (const { level: l, solve } of rows) {
    const flags = [l.breather ? 'breather' : '', l.introduces ? `intro:${l.introduces}` : '']
      .filter(Boolean)
      .join(' ');
    lines.push(
      `${pad(l.id, 6)}${pad(houseOfLevel(l.index) + 1, 4)}${pad(l.archetype, 11)}${pad(l.roomKind, 12)}${pad(l.tools.length, 6)}` +
        `${pad(l.mechanics.join(',') || '-', 26)}${lpad(l.slots.length, 6)}${lpad(l.slabs.length, 6)}${lpad(l.par.cuts, 5)}` +
        `${lpad((l.par.waste * 100).toFixed(0) + '%', 7)}${lpad(l.difficulty.score.toFixed(1), 6)}${lpad(l.difficulty.estimatedSeconds, 5)}` +
        `${lpad(solve.nodes, 6)}  ${solve.solved ? 'YES' : 'NO'}${flags ? `  ${flags}` : ''}`,
    );
  }
  lines.push('');
  lines.push('Difficulty by house (mean score, mean estimated seconds):');
  const houses = new Map<number, ReportRow[]>();
  for (const r of rows)
    houses.set(houseOfLevel(r.level.index), [...(houses.get(houseOfLevel(r.level.index)) ?? []), r]);
  for (const [h, list] of houses) {
    const mean = (f: (r: ReportRow) => number): number => list.reduce((s, r) => s + f(r), 0) / list.length;
    lines.push(
      `  house ${lpad(h + 1, 2)}: score ${mean((r) => r.level.difficulty.score)
        .toFixed(1)
        .padStart(5)}  seconds ${mean((r) => r.level.difficulty.estimatedSeconds)
        .toFixed(0)
        .padStart(3)}`,
    );
  }
  const breathers = rows.filter((r) => r.level.breather);
  const breatherEasier = breathers.filter((b) => {
    const prev = rows.filter((r) => r.level.index < b.level.index && r.level.index >= b.level.index - 4);
    const meanPrev = prev.reduce((s, r) => s + r.level.difficulty.score, 0) / Math.max(1, prev.length);
    return b.level.difficulty.score < meanPrev;
  }).length;
  lines.push('');
  lines.push(`Breather levels easier than the 4 levels before them: ${breatherEasier} / ${breathers.length}`);
  const seconds = rows.map((r) => r.level.difficulty.estimatedSeconds);
  const short = seconds.filter((s) => s <= 35).length;
  const long = seconds.filter((s) => s >= 55).length;
  lines.push(
    `Estimated length: short (<=35 s) ${short}, medium ${rows.length - short - long}, long (>=55 s) ${long}`,
  );
  return lines.join('\n') + '\n';
}
