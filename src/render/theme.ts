import type { RoomKind, ToolId } from '../levels/types';
import { palette } from '../ui/tokens';

/**
 * Every colour and material parameter the 3D scene uses. Swap this object to restyle the game or to
 * hand over to artist-made assets later; nothing else in render/ hard-codes a colour.
 */
export interface SceneTheme {
  readonly background: { readonly top: string; readonly bottom: string };
  readonly light: {
    readonly direction: readonly [number, number, number];
    readonly color: string;
    readonly ambientTop: string;
    readonly ambientBottom: string;
  };
  readonly toon: { readonly gloss: number; readonly rim: number };
  readonly outline: { readonly color: string; readonly width: number };
  readonly tile: {
    readonly thickness: number;
    readonly thickThickness: number;
    readonly bevel: number;
    readonly body: string;
    readonly thickBody: string;
    readonly glass: string;
    readonly broken: string;
  };
  readonly floor: {
    readonly screed: string;
    readonly grout: string;
    readonly slotLine: string;
    readonly slotGlow: string;
  };
  readonly wall: Readonly<
    Record<RoomKind, { readonly wall: string; readonly trim: string; readonly tile: string }>
  >;
  readonly bench: {
    readonly top: string;
    readonly edge: string;
    readonly mat: string;
    readonly ruler: string;
  };
  readonly cutLine: {
    readonly idle: string;
    readonly perfect: string;
    readonly good: string;
    readonly miss: string;
    /** A stroke the smart magnet locked onto a useful cut that does not finish a piece yet. */
    readonly guide: string;
  };
  /** Particle colours sprayed along a fresh cut, per tool (dust, sparks, water, laser glow). */
  readonly cutFx: Readonly<Record<ToolId, readonly string[]>>;
  readonly props: Readonly<Record<string, string>>;
}

const homeWall = { wall: '#f7e7cf', trim: palette.wood, tile: '#ffffff' };

export const DEFAULT_THEME: SceneTheme = {
  background: { top: palette.skyTop, bottom: palette.skyBottom },
  light: {
    direction: [-0.45, 1, 0.55],
    color: '#fff4e0',
    ambientTop: '#b9c9ee',
    ambientBottom: '#6d6a80',
  },
  toon: { gloss: 0.55, rim: 0.4 },
  outline: { color: '#23263a', width: 0.022 },
  tile: {
    thickness: 0.07,
    thickThickness: 0.13,
    bevel: 0.018,
    body: '#efe4d2',
    thickBody: '#c97b54',
    glass: '#7fd9e6',
    broken: '#cfc6b8',
  },
  floor: { screed: palette.screed, grout: palette.grout, slotLine: '#ffffff', slotGlow: palette.goldLight },
  wall: {
    bathroom: { wall: '#d8eef5', trim: palette.turquoise, tile: '#ffffff' },
    kitchen: { wall: '#fbe6c4', trim: palette.orange, tile: '#fff8ea' },
    balcony: { wall: '#f4dcc8', trim: palette.tulip, tile: '#fff1e0' },
    hallway: homeWall,
    livingRoom: { wall: '#efe0f0', trim: palette.cobalt, tile: '#fff' },
    pantry: homeWall,
    laundry: { wall: '#dfeaf7', trim: palette.cobaltLight, tile: '#fff' },
    terrace: { wall: '#f6e2c6', trim: palette.emerald, tile: '#fff' },
    hamam: { wall: '#f1ebe0', trim: palette.gold, tile: '#fffaf0' },
    courtyard: { wall: '#efe2cc', trim: palette.turquoiseDeep, tile: '#fff' },
    cafe: { wall: '#f3d9c4', trim: palette.tulipDeep, tile: '#fff' },
    poolside: { wall: '#e3f3f2', trim: palette.turquoise, tile: '#fff' },
    shop: { wall: '#e9e6f6', trim: palette.cobaltDeep, tile: '#fff' },
    garden: { wall: '#e6f1da', trim: palette.emeraldDeep, tile: '#fff' },
  },
  bench: { top: palette.wood, edge: palette.woodDeep, mat: '#2f6f5e', ruler: '#20263a' },
  cutLine: {
    idle: '#ffffff',
    perfect: palette.gold,
    good: palette.emeraldLight,
    miss: palette.orangeLight,
    guide: palette.turquoiseLight,
  },
  cutFx: {
    glassCutter: ['#ffffff', '#dfe9f2', '#f3ede2'],
    wetSaw: ['#9fdcf0', '#e5f6fb', '#d8cfbf'],
    grinder: ['#ffb347', '#ffe08a', '#ff7a3d'],
    laser: ['#ff5d6c', '#ffc2c8', '#ffffff'],
  },
  props: {
    water: '#3fc4e0',
    waterDeep: '#1d8fb8',
    stone: '#e9e1d3',
    column: '#f2ebe0',
    beam: '#d6cdbf',
    pipe: '#b9c2cc',
    metal: '#d5dbe3',
    plant: palette.emerald,
    pot: palette.orange,
    cat: '#f0a04b',
    catDark: '#b5651d',
    window: '#bfe6ff',
  },
};

let current: SceneTheme = DEFAULT_THEME;

export const theme = (): SceneTheme => current;

export function setTheme(next: SceneTheme): void {
  current = next;
}
