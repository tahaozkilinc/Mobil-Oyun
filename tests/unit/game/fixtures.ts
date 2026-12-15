import { boundsOf } from '../../../src/geometry/bounds';
import type { Shape } from '../../../src/geometry/shape';
import { rectShape } from '../../../src/geometry/shape';
import { ALL_QUARTER_TURNS, vec } from '../../../src/geometry/vec';
import type { LevelDef, SlabDef, SlotDef } from '../../../src/levels/types';

export function slot(id: string, shape: Shape, extra: Partial<SlotDef> = {}): SlotDef {
  return {
    id,
    shape,
    cellOrigin: vec(0, 0),
    material: 'ceramic',
    thickness: 'standard',
    rotations: ALL_QUARTER_TURNS,
    tool: 'glassCutter',
    ...extra,
  };
}

export function slab(id: string, extra: Partial<SlabDef> = {}): SlabDef {
  return {
    id,
    shape: rectShape(0, 0, 1, 1),
    material: 'ceramic',
    thickness: 'standard',
    patterned: false,
    cutBudget: 3,
    spare: false,
    ...extra,
  };
}

export function testLevel(slots: SlotDef[], slabs: SlabDef[], extra: Partial<LevelDef> = {}): LevelDef {
  const outline = rectShape(0, 0, 4, 4);
  return {
    id: 'test',
    index: 0,
    seed: 1,
    archetype: 'rect',
    roomKind: 'bathroom',
    room: {
      floor: [outline],
      outline,
      obstacles: [],
      circles: [],
      gridOrigin: vec(0, 0),
      bounds: boundsOf(outline.outer),
    },
    tiles: [],
    slots,
    slabs,
    tools: ['glassCutter'],
    mechanics: [],
    par: { cuts: 1, waste: 0.25 },
    difficulty: {
      requiredCuts: 1,
      shapeVariety: 1,
      minSlotArea: 0.5,
      toolRank: 0,
      mechanicCount: 0,
      score: 1,
      estimatedSeconds: 10,
    },
    introduces: null,
    breather: false,
    ...extra,
  };
}
