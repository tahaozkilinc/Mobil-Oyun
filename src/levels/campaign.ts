import type { LevelParams, SlabSize } from './generator';
import { hashSeed, Rng } from './rng';
import type { Archetype, Mechanic, RoomKind, ToolId } from './types';
import { TOOL_ORDER } from './types';

export const LEVELS_PER_HOUSE = 6;
export const HOUSE_COUNT = 25;
export const CAMPAIGN_LENGTH = LEVELS_PER_HOUSE * HOUSE_COUNT;
/** Every fifth level is a short, easy breather after a run of harder ones. */
const BREATHER_PERIOD = 5;
const CAMPAIGN_SEED = 'fayans-ustasi-campaign-v1';
const BASE_SLOTS = 3;
/** One more slot every this many houses. */
const HOUSES_PER_EXTRA_SLOT = 3;
const MAX_SLOTS = 10;
/** Extra slots by position inside a house: a gentle wave of longer and shorter rooms. */
const SLOT_WAVE: readonly number[] = [0, 1, 2, 0, 2, 1];
const FULL_SLOT_SHARE_MIN = 0.1;
const FULL_SLOT_SHARE_MAX = 0.3;
const CUT_LIMIT_CHANCE = 0.45;
const EXTRA_MECHANIC_CHANCE = 0.6;
const TWO_EXTRA_MECHANICS_FROM_HOUSE = 12;
const ONE_EXTRA_MECHANIC_FROM_HOUSE = 5;
const TIGHT_BUDGET_FROM_HOUSE = 10;
const SLACK_BREATHER = 3;
const SLACK_DEFAULT = 2;
const SLACK_LIMITED = 1;
const SPARE_SLAB_CHANCE = 0.4;
const GENEROUS_HOUSES = 2;
const FIRST_LONG_SLAB_LEVEL = 5;
const LONG_SLAB_CHANCE_BASE = 0.2;
const LONG_SLAB_CHANCE_PER_HOUSE = 0.03;
const LONG_SLAB_CHANCE_MAX = 0.6;
const ROOM_MIN_SIDE = 3;
const ROOM_MAX_SIDE = 5.5;
const ROOM_AREA_PER_SLOT = 2.2;
const ROOM_MIN_AREA = 9;
const ROUND_ROOM_BASE_SIDE = 4.25;
const ROUND_ROOM_SIDE_PER_SLOT = 0.25;
const ROUND_ROOM_SLOTS_BEFORE_GROWTH = 6;
const ROOM_STEP = 0.125;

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
  // Guests from abroad: five more houses after the grand opening.
  {
    rooms: ['poolside', 'terrace', 'garden', 'poolside', 'bathroom', 'poolside'],
    archetypes: ['pool', 'slanted', 'columns', 'pipes'],
  },
  {
    rooms: ['shop', 'courtyard', 'kitchen', 'shop', 'hamam', 'courtyard'],
    archetypes: ['courtyard', 'columns', 'pipes', 'lshape'],
  },
  {
    rooms: ['shop', 'bathroom', 'shop', 'hallway', 'cafe', 'shop'],
    archetypes: ['columns', 'pipes', 'slanted', 'lshape', 'rect'],
  },
  {
    rooms: ['terrace', 'kitchen', 'garden', 'poolside', 'bathroom', 'terrace'],
    archetypes: ['slanted', 'pool', 'courtyard', 'pipes'],
  },
  {
    rooms: ['livingRoom', 'bathroom', 'kitchen', 'balcony', 'courtyard', 'garden'],
    archetypes: ['columns', 'pipes', 'pool', 'hamam', 'courtyard', 'lshape', 'slanted'],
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
    const growth = Math.max(0, slotCount - ROUND_ROOM_SLOTS_BEFORE_GROWTH) * ROUND_ROOM_SIDE_PER_SLOT;
    const side = Math.min(ROOM_MAX_SIDE, ROUND_ROOM_BASE_SIDE + growth);
    return { width: side, depth: side };
  }
  const area = Math.max(ROOM_MIN_AREA, slotCount * ROOM_AREA_PER_SLOT);
  const width = rng.stepped(ROOM_MIN_SIDE, ROOM_MAX_SIDE, ROOM_STEP);
  const depth = Math.max(
    ROOM_MIN_SIDE,
    Math.min(ROOM_MAX_SIDE, Math.round(area / width / ROOM_STEP) * ROOM_STEP),
  );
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
  const base = BASE_SLOTS + Math.floor(tier / HOUSES_PER_EXTRA_SLOT);
  let slotCount = breather ? Math.max(2, base - 1) : base + SLOT_WAVE[position];
  if (introduces) slotCount = Math.max(2, base - 1);
  if (index === 0) slotCount = 2;
  slotCount = Math.min(slotCount, MAX_SLOTS);
  const fullSlots = breather
    ? Math.ceil(slotCount / 2)
    : index === 0
      ? 1
      : Math.max(0, Math.round(slotCount * rng.range(FULL_SLOT_SHARE_MIN, FULL_SLOT_SHARE_MAX)));

  const archetypeTool = ARCHETYPE_TOOL[archetype];
  const focusTool =
    toolIntro ?? (archetypeTool && tools.includes(archetypeTool) && !breather ? archetypeTool : null);

  const known = introducedBefore(index);
  const mechanics: Mechanic[] = [];
  if (mechanicIntro) mechanics.push(mechanicIntro);
  if (!breather && !introduces) {
    if (known.includes('cutLimit') && rng.chance(CUT_LIMIT_CHANCE)) mechanics.push('cutLimit');
    const optional = rng.shuffle(OPTIONAL_MECHANICS.filter((m) => known.includes(m)));
    const extra = tier >= TWO_EXTRA_MECHANICS_FROM_HOUSE ? 2 : tier >= ONE_EXTRA_MECHANIC_FROM_HOUSE ? 1 : 0;
    for (const m of optional.slice(0, extra)) if (rng.chance(EXTRA_MECHANIC_CHANCE)) mechanics.push(m);
  }
  if (mechanics.includes('glass') && fullSlots === 0) mechanics.splice(mechanics.indexOf('glass'), 1);

  const cutLimited = mechanics.includes('cutLimit');
  const cutSlack = breather
    ? SLACK_BREATHER
    : cutLimited
      ? tier >= TIGHT_BUDGET_FROM_HOUSE
        ? 0
        : SLACK_LIMITED
      : SLACK_DEFAULT;
  const spareSlabs =
    breather || tier < GENEROUS_HOUSES || introduces ? 1 : rng.chance(SPARE_SLAB_CHANCE) ? 1 : 0;
  const longSlabChance = Math.min(
    LONG_SLAB_CHANCE_MAX,
    LONG_SLAB_CHANCE_BASE + tier * LONG_SLAB_CHANCE_PER_HOUSE,
  );
  const slabSize: SlabSize =
    index < FIRST_LONG_SLAB_LEVEL ? '1x1' : rng.chance(longSlabChance) ? '2x1' : '1x1';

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
