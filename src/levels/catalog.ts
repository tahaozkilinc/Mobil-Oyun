import { deserializeLevel } from './serialize';
import type { LevelDef, RoomKind } from './types';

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

const ROOM_KINDS: ReadonlySet<string> = new Set<RoomKind>([
  'bathroom',
  'kitchen',
  'balcony',
  'hallway',
  'livingRoom',
  'pantry',
  'laundry',
  'terrace',
  'hamam',
  'courtyard',
  'cafe',
  'poolside',
  'shop',
  'garden',
]);

/** Room kind of every campaign level, read straight from the file without parsing geometry. */
export async function campaignRoomKinds(): Promise<RoomKind[]> {
  const { levels } = await campaignFile();
  return levels.map((raw) => {
    const kind = typeof raw === 'object' && raw !== null ? (raw as { roomKind?: unknown }).roomKind : null;
    return typeof kind === 'string' && ROOM_KINDS.has(kind) ? (kind as RoomKind) : 'bathroom';
  });
}
