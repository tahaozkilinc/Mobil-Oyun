import type { LevelParams, SlabSize } from './generator';
import { hashSeed, Rng } from './rng';
import type { Archetype, Mechanic, RoomKind, ToolId } from './types';
import { TOOL_ORDER } from './types';

export const LEVELS_PER_HOUSE = 6;
export const HOUSE_COUNT = 20;
export const CAMPAIGN_LENGTH = LEVELS_PER_HOUSE * HOUSE_COUNT;
/** Every fifth level is a short, easy breather after a run of harder ones. */
const BREATHER_PERIOD = 5;
const CAMPAIGN_SEED = 'fayans-ustasi-campaign-v1';

export interface HousePlan {
  readonly rooms: readonly RoomKind[];
  readonly archetypes: readonly Archetype[];
  /** Tool handed over at the start of this house. */
  readonly unlocks?: ToolId;
  /** Mechanics introduced in this house, by position within the house. */
  readonly introductions?: Readonly<Record<number, Mechanic>>;
}

export const HOUSES: readonly HousePlan[] = [
  { rooms: ['bathroom', 'kitchen', 'hallway', 'balcony', 'pantry', 'livingRoom'], archetypes: ['rect'] },
  {
    rooms: ['kitchen', 'bathroom', 'laundry', 'hallway', 'balcony', 'livingRoom'],
    archetypes: ['rect', 'lshape'],
    introductions: { 2: 'cutLimit' },
  },
  {
    rooms: ['bathroom', 'terrace', 'kitchen', 'hallway', 'balcony', 'shop'],
    archetypes: ['slanted', 'lshape', 'rect'],
  },
  {
    rooms: ['cafe', 'kitchen', 'bathroom', 'cafe', 'hallway', 'cafe'],
    archetypes: ['slanted', 'rect', 'lshape'],
    introductions: { 1: 'pattern' },
  },
  {
    rooms: ['livingRoom', 'kitchen', 'bathroom', 'hallway', 'shop', 'livingRoom'],
    archetypes: ['columns', 'lshape', 'rect'],
    unlocks: 'wetSaw',
    introductions: { 2: 'thickness' },
  },
  {
    rooms: ['shop', 'bathroom', 'kitchen', 'terrace', 'hallway', 'shop'],
    archetypes: ['columns', 'slanted', 'lshape'],
    introductions: { 1: 'broken' },
  },
  {
    rooms: ['poolside', 'garden', 'poolside', 'terrace', 'poolside', 'garden'],
    archetypes: ['pool', 'columns', 'rect'],
    unlocks: 'grinder',
  },
  {
    rooms: ['poolside', 'bathroom', 'poolside', 'cafe', 'poolside', 'terrace'],
    archetypes: ['pool', 'slanted', 'columns'],
    introductions: { 1: 'glass' },
  },
  {
    rooms: ['hamam', 'hamam', 'bathroom', 'hamam', 'hallway', 'hamam'],
    archetypes: ['hamam', 'pool', 'columns'],
  },
  {
    rooms: ['cafe', 'garden', 'kitchen', 'cafe', 'terrace', 'cafe'],
    archetypes: ['columns', 'pool', 'lshape', 'slanted'],
    introductions: { 0: 'cat' },
  },
  {
    rooms: ['bathroom', 'laundry', 'kitchen', 'bathroom', 'laundry', 'bathroom'],
    archetypes: ['pipes', 'columns', 'rect'],
    unlocks: 'laser',
  },
  {
    rooms: ['courtyard', 'bathroom', 'courtyard', 'kitchen', 'hallway', 'courtyard'],
    archetypes: ['courtyard', 'pipes', 'hamam'],
  },
  {
    rooms: ['hamam', 'poolside', 'hamam', 'hamam', 'garden', 'hamam'],
    archetypes: ['hamam', 'pool', 'pipes', 'slanted'],
  },
  {
    rooms: ['cafe', 'shop', 'cafe', 'kitchen', 'cafe', 'shop'],
    archetypes: ['columns', 'pipes', 'lshape', 'slanted'],
  },
  {
    rooms: ['courtyard', 'garden', 'courtyard', 'terrace', 'courtyard', 'courtyard'],
    archetypes: ['courtyard', 'pool', 'columns'],
  },
  {
    rooms: ['bathroom', 'kitchen', 'livingRoom', 'laundry', 'balcony', 'bathroom'],
    archetypes: ['pipes', 'lshape', 'slanted', 'columns'],
  },
  {
    rooms: ['poolside', 'terrace', 'poolside', 'garden', 'poolside', 'poolside'],
    archetypes: ['pool', 'slanted', 'pipes'],
  },
  {
    rooms: ['hamam', 'hamam', 'courtyard', 'hamam', 'hamam', 'hamam'],
    archetypes: ['hamam', 'courtyard', 'pipes'],
  },
  {
    rooms: ['shop', 'cafe', 'kitchen', 'bathroom', 'hallway', 'livingRoom'],
    archetypes: ['columns', 'pipes', 'pool', 'lshape', 'slanted'],
  },
  {
    rooms: ['courtyard', 'hamam', 'poolside', 'cafe', 'courtyard', 'courtyard'],
    archetypes: ['courtyard', 'hamam', 'pool', 'pipes', 'columns'],
  },
];

/** The tool an archetype is built to exercise once that tool is available. */
const ARCHETYPE_TOOL: Partial<Record<Archetype, ToolId>> = {
  columns: 'wetSaw',
  pool: 'grinder',
  hamam: 'grinder',
  pipes: 'laser',
  courtyard: 'grinder',
};

/** Outdoor and special archetypes always look like the place they are named after. */
const ARCHETYPE_ROOM: Partial<Record<Archetype, RoomKind>> = {
  pool: 'poolside',
  hamam: 'hamam',
  courtyard: 'courtyard',
};
const SPECIAL_ROOMS: readonly RoomKind[] = ['poolside', 'hamam', 'courtyard'];

function roomFor(archetype: Archetype, planned: RoomKind, house: HousePlan): RoomKind {
  const fixed = ARCHETYPE_ROOM[archetype];
  if (fixed) return fixed;
  if (!SPECIAL_ROOMS.includes(planned)) return planned;
  return house.rooms.find((r) => !SPECIAL_ROOMS.includes(r)) ?? 'bathroom';
}

const OPTIONAL_MECHANICS: readonly Mechanic[] = ['pattern', 'thickness', 'broken', 'glass', 'cat'];

function toolsUpTo(houseIndex: number): ToolId[] {
  const unlocked: ToolId[] = ['glassCutter'];
  for (let h = 0; h <= houseIndex; h++) {
    const tool = HOUSES[h].unlocks;
    if (tool && !unlocked.includes(tool)) unlocked.push(tool);
  }
  return TOOL_ORDER.filter((t) => unlocked.includes(t));
}

function introducedBefore(levelIndex: number): Mechanic[] {
  const found: Mechanic[] = [];
  HOUSES.forEach((house, h) => {
    for (const [pos, mechanic] of Object.entries(house.introductions ?? {})) {
      if (h * LEVELS_PER_HOUSE + Number(pos) < levelIndex) found.push(mechanic);
    }
  });
  return found;
}

function roomSize(slotCount: number, archetype: Archetype, rng: Rng): { width: number; depth: number } {
  if (archetype === 'hamam' || archetype === 'courtyard') {
    const side = Math.min(5.5, 4.25 + Math.max(0, slotCount - 6) * 0.25);
    return { width: side, depth: side };
  }
  const area = Math.max(9, slotCount * 2.2);
  const width = rng.stepped(3, 5.5, 0.125);
  const depth = Math.max(3, Math.min(5.5, Math.round((area / width) * 8) / 8));
  return { width, depth };
}

export function campaignParams(index: number): LevelParams {
  const houseIndex = Math.floor(index / LEVELS_PER_HOUSE);
  const position = index % LEVELS_PER_HOUSE;
  const house = HOUSES[houseIndex];
  const seed = hashSeed(CAMPAIGN_SEED, index);
  const rng = new Rng(seed);
  const tools = toolsUpTo(houseIndex);
  const breather = index % BREATHER_PERIOD === BREATHER_PERIOD - 1;
  const toolIntro = position === 0 && house.unlocks ? house.unlocks : null;
  const mechanicIntro = house.introductions?.[position] ?? null;
  const introduces = toolIntro ?? mechanicIntro;

  const archetype: Archetype =
    toolIntro !== null
      ? ((Object.keys(ARCHETYPE_TOOL) as Archetype[]).find((a) => ARCHETYPE_TOOL[a] === toolIntro) ??
        house.archetypes[0])
      : house.archetypes[(position + houseIndex) % house.archetypes.length];

  const tier = houseIndex;
  const base = 3 + Math.floor(tier / 3);
  const wave = [0, 1, 2, 0, 2, 1][position];
  let slotCount = breather ? Math.max(2, base - 1) : base + wave;
  if (introduces) slotCount = Math.max(2, base - 1);
  if (index === 0) slotCount = 2;
  slotCount = Math.min(slotCount, 10);
  const fullSlots = breather
    ? Math.ceil(slotCount / 2)
    : index === 0
      ? 1
      : Math.max(0, Math.round(slotCount * rng.range(0.1, 0.3)));

  const archetypeTool = ARCHETYPE_TOOL[archetype];
  const focusTool =
    toolIntro ?? (archetypeTool && tools.includes(archetypeTool) && !breather ? archetypeTool : null);

  const known = introducedBefore(index);
  const mechanics: Mechanic[] = [];
  if (mechanicIntro) mechanics.push(mechanicIntro);
  if (!breather && !introduces) {
    if (known.includes('cutLimit') && rng.chance(0.45)) mechanics.push('cutLimit');
    const optional = rng.shuffle(OPTIONAL_MECHANICS.filter((m) => known.includes(m)));
    const extra = tier >= 12 ? 2 : tier >= 5 ? 1 : 0;
    for (const m of optional.slice(0, extra)) if (rng.chance(0.6)) mechanics.push(m);
  }
  if (mechanics.includes('glass') && fullSlots === 0) mechanics.splice(mechanics.indexOf('glass'), 1);

  const cutLimited = mechanics.includes('cutLimit');
  const cutSlack = breather ? 3 : cutLimited ? (tier >= 10 ? 0 : 1) : 2;
  const spareSlabs = breather || tier < 2 || introduces ? 1 : rng.chance(0.4) ? 1 : 0;
  const slabSize: SlabSize = index < 5 ? '1x1' : rng.chance(Math.min(0.6, 0.2 + tier * 0.03)) ? '2x1' : '1x1';

  return {
    id: `c${String(index + 1).padStart(3, '0')}`,
    index,
    seed,
    archetype,
    roomKind: roomFor(archetype, house.rooms[position], house),
    size: roomSize(slotCount, archetype, rng),
    slotCount,
    fullSlots: Math.min(fullSlots, slotCount - 1),
    slabSize,
    tools,
    focusTool,
    mechanics,
    cutSlack,
    spareSlabs,
    introduces,
    breather,
  };
}

export const houseOfLevel = (index: number): number => Math.floor(index / LEVELS_PER_HOUSE);
