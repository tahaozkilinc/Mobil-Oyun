import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deserializeLevel } from '../src/levels/serialize';
import { solveLevel } from '../src/levels/solver';
import { formatReport } from './levelReport';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INPUT = resolve(root, 'src/levels/data/campaign.json');
const REPORT = resolve(root, 'reports/levels-solver.txt');

const data = JSON.parse(readFileSync(INPUT, 'utf8')) as { version: number; levels: unknown[] };
const rows = data.levels.map((raw) => {
  const level = deserializeLevel(raw);
  const solve = solveLevel(level);
  console.info(
    `${level.id} ${solve.solved ? 'solved' : 'NOT SOLVED'} in ${solve.nodes} nodes, ${solve.totalCuts} cuts, ${solve.perfectCount}/${level.slots.length} perfect`,
  );
  return { level, solve };
});
const report = formatReport('Solver verification of the shipped campaign', rows);
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, report);
console.info(report.split('\n').slice(0, 3).join('\n'));
const unsolved = rows.filter((r) => !r.solve.solved);
if (unsolved.length > 0) {
  console.error(`Unsolvable levels: ${unsolved.map((r) => r.level.id).join(', ')}`);
  process.exit(1);
}
