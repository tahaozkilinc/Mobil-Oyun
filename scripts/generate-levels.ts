import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMPAIGN_LENGTH, campaignParams, houseOfLevel } from '../src/levels/campaign';
import type { GeneratedLevel, LevelParams } from '../src/levels/generator';
import { generateLevel, isGenerated } from '../src/levels/generator';
import { serializeLevel } from '../src/levels/serialize';
import { formatReport } from './levelReport';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = resolve(root, 'src/levels/data/campaign.json');
const REPORT = resolve(root, 'reports/levels-generation.txt');

/** Easier variants tried, in order, if a level cannot be generated as planned. */
function relaxations(params: LevelParams): LevelParams[] {
  return [
    params,
    { ...params, slotCount: Math.max(2, params.slotCount - 1), seed: params.seed ^ 0x5bd1e995 },
    {
      ...params,
      slotCount: Math.max(2, params.slotCount - 1),
      mechanics: params.mechanics.filter((m) => m === params.introduces),
      seed: params.seed ^ 0x27d4eb2d,
    },
    {
      ...params,
      slotCount: Math.max(2, params.slotCount - 2),
      fullSlots: 1,
      slabSize: '1x1',
      mechanics: [],
      focusTool: params.focusTool,
      seed: params.seed ^ 0x165667b1,
    },
  ];
}

interface Row {
  readonly generated: GeneratedLevel;
  readonly relaxed: number;
  readonly failedAttempts: number;
  readonly ms: number;
}

const rows: Row[] = [];
const started = performance.now();
for (let index = 0; index < CAMPAIGN_LENGTH; index++) {
  const t0 = performance.now();
  let failedAttempts = 0;
  let found: Row | null = null;
  const variants = relaxations(campaignParams(index));
  for (let v = 0; v < variants.length && !found; v++) {
    const result = generateLevel(variants[v]);
    if (isGenerated(result)) {
      failedAttempts += result.attempts - 1;
      found = { generated: result, relaxed: v, failedAttempts, ms: performance.now() - t0 };
    } else {
      failedAttempts += result.attempts;
    }
  }
  if (!found) throw new Error(`Level ${index + 1} could not be generated even after relaxing it`);
  rows.push(found);
  const l = found.generated.level;
  console.info(
    `${l.id} house ${houseOfLevel(index) + 1} ${l.archetype.padEnd(9)} slots ${String(l.slots.length).padStart(2)} par ${String(l.par.cuts).padStart(2)} ` +
      `diff ${l.difficulty.score.toFixed(1).padStart(5)} ${found.relaxed ? `relaxed:${found.relaxed} ` : ''}${Math.round(found.ms)}ms`,
  );
}

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(
  OUTPUT,
  JSON.stringify({ version: 1, levels: rows.map((r) => serializeLevel(r.generated.level)) }),
);
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(
  REPORT,
  formatReport(
    'Generation report',
    rows.map((r) => ({
      level: r.generated.level,
      solve: r.generated.solve,
      attempts: r.generated.attempts,
      relaxed: r.relaxed,
      failedAttempts: r.failedAttempts,
    })),
  ) + `\nTotal generation time: ${((performance.now() - started) / 1000).toFixed(1)} s\n`,
);
console.info(`Wrote ${rows.length} levels to ${OUTPUT}`);
console.info(`Report: ${REPORT}`);
