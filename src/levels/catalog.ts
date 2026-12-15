import { deserializeLevel } from './serialize';
import type { LevelDef } from './types';

interface CampaignFile {
  readonly version: number;
  readonly levels: readonly unknown[];
}

let file: Promise<CampaignFile> | null = null;
const parsed = new Map<number, LevelDef>();

/** Loads the shipped campaign lazily (it is a separate chunk) and parses levels on demand. */
function campaignFile(): Promise<CampaignFile> {
  file ??= import('./data/campaign.json').then((m) => m.default as CampaignFile);
  return file;
}

export async function campaignSize(): Promise<number> {
  return (await campaignFile()).levels.length;
}

export async function campaignLevel(index: number): Promise<LevelDef> {
  const hit = parsed.get(index);
  if (hit) return hit;
  const { levels } = await campaignFile();
  const raw = levels[Math.max(0, Math.min(levels.length - 1, index))];
  const level = deserializeLevel(raw);
  parsed.set(index, level);
  return level;
}
