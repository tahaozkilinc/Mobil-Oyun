import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Bounds } from '../geometry/bounds';
import { boundsCenter, boundsOf } from '../geometry/bounds';
import type { Ring } from '../geometry/ring';
import { withWinding } from '../geometry/ring';
import type { Shape } from '../geometry/shape';
import type { Placement } from '../geometry/fit';
import type { Vec2 } from '../geometry/vec';
import type { LevelDef, ObstacleDef, SlotDef, TileDef } from '../levels/types';
import type { PatternId } from '../meta/patterns';
import {
  extrudeShape,
  flatShape,
  mergeByGroups,
  offsetRing,
  outlineGeometry,
  ribbonGeometry,
  safeBevel,
} from './builders';
import type { FxMaterial } from './fxMaterials';
import {
  createAoMaterial,
  createGroutMaterial,
  createSlotMarkerMaterial,
  createWaterMaterial,
} from './fxMaterials';
import type { PieceMesh } from './pieceMesh';
import { tileHeight, tileMaterials } from './pieceMesh';
import { palette } from '../ui/tokens';
import { theme } from './theme';
import { blobShadowTexture, wallTileTexture } from './textures';
import { createOutlineMaterial, createToonMaterial } from './toonMaterial';

const WALL_THICKNESS = 0.16;
const PLINTH_DEPTH = 0.5;
const BACK_WALL_HEIGHT = 0.95;
const LOW_WALL_HEIGHT = 0.22;
/** Walls whose outward normal points this much away from the camera are drawn tall. */
const BACK_WALL_NORMAL = 0.55;
const AO_WIDTH = 0.34;
const OBSTACLE_AO_WIDTH = 0.2;
const SLOT_MARKER_WIDTH = 0.055;
const COLUMN_HEIGHT = 0.95;
const BOX_HEIGHT = 0.42;
/** Wall columns rise a little above the back wall so they read as structure, not as wall. */
const BEAM_HEIGHT = BACK_WALL_HEIGHT + 0.04;
/** Columns on the cut-away side walls are cut away with them, so they hide no tiles behind them. */
const BEAM_CUTAWAY_HEIGHT = LOW_WALL_HEIGHT + 0.14;
const STONE_HEIGHT = 0.2;
const POOL_WATER_Y = -0.14;
const WINDOW_MIN_WALL = 2;
const GROUND_SHADOW_OPACITY = 0.35;

export interface Stage {
  readonly center: THREE.Vector3;
  readonly width: number;
  readonly depth: number;
  readonly maxScale: number;
}

/** 2D plane point (room units) to the room group's local 3D space. */
const local = (p: Vec2, h = 0): THREE.Vector3 => new THREE.Vector3(p.x, h, -p.y);

const ccw = (ring: Ring): Ring => withWinding(ring, true);

interface SlotView {
  readonly def: SlotDef;
  readonly marker: THREE.Mesh<THREE.BufferGeometry, FxMaterial>;
  readonly tint: THREE.Mesh | null;
}

/**
 * The customer's room as a little diorama: plinth, walls, the existing floor, obstacles, slot
 * markers, the grout layer for the finale and the pieces the player has laid.
 */
export class RoomView {
  readonly group = new THREE.Group();
  readonly bounds: Bounds;
  readonly tileTop: number;
  scale = 1;
  private readonly slots = new Map<string, SlotView>();
  private readonly placed = new Map<string, PieceMesh>();
  private readonly grout: THREE.Mesh<THREE.BufferGeometry, FxMaterial>;
  private readonly groutPatches = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly frameBounds: Bounds;

  constructor(
    readonly level: LevelDef,
    readonly pattern: PatternId,
  ) {
    this.bounds = level.room.bounds;
    this.tileTop = tileHeight({ material: 'ceramic', thickness: 'standard' });
    const outline = ccw(level.room.outline.outer);
    const plinthRing = offsetRing(outline, WALL_THICKNESS);
    this.frameBounds = boundsOf(plinthRing);

    this.buildGroundShadow();
    this.buildPlinth(plinthRing);
    this.buildWalls(outline, plinthRing);
    this.buildFloorTiles();
    for (const o of level.room.obstacles) this.buildObstacle(o);
    this.buildAo(outline);
    for (const slot of level.slots) this.buildSlot(slot);

    const groutGeometry = mergeByGroups(
      level.room.floor.map((f) => flatShape(f, this.tileTop * 0.7)),
      1,
    );
    this.grout = new THREE.Mesh(groutGeometry, createGroutMaterial(theme().floor.grout));
    this.grout.visible = false;
    this.grout.renderOrder = 3;
    this.track(groutGeometry, this.grout.material);
    this.group.add(this.grout, this.groutPatches);
  }

  /** Fits the room into a stage rectangle on the ground. */
  layout(stage: Stage): void {
    const w = this.frameBounds.maxX - this.frameBounds.minX;
    const d = this.frameBounds.maxY - this.frameBounds.minY;
    this.scale = Math.min(stage.width / w, stage.depth / d, stage.maxScale);
    const c = boundsCenter(this.frameBounds);
    this.group.scale.setScalar(this.scale);
    this.group.position.set(
      stage.center.x - c.x * this.scale,
      stage.center.y,
      stage.center.z + c.y * this.scale,
    );
    this.group.updateMatrixWorld(true);
    for (const piece of this.placed.values()) piece.setWorldScale(this.scale);
  }

  /** World-space points that must stay on screen (plinth bottom corners and wall tops). */
  framePoints(): THREE.Vector3[] {
    const b = this.frameBounds;
    const pts: THREE.Vector3[] = [];
    for (const x of [b.minX, b.maxX]) {
      for (const y of [b.minY, b.maxY]) {
        pts.push(
          this.toWorld({ x, y }, -PLINTH_DEPTH),
          this.toWorld({ x, y }, y === b.maxY ? BACK_WALL_HEIGHT : LOW_WALL_HEIGHT),
        );
      }
    }
    return pts;
  }

  toWorld(p: Vec2, h = 0): THREE.Vector3 {
    return local(p, h).applyMatrix4(this.group.matrixWorld);
  }

  /** World transform a piece must have to sit in a slot with the given placement. */
  placementMatrix(placement: Placement): THREE.Matrix4 {
    const m = new THREE.Matrix4().makeRotationY((placement.turns * Math.PI) / 2);
    m.setPosition(placement.offset.x, 0, -placement.offset.y);
    return new THREE.Matrix4().multiplyMatrices(this.group.matrixWorld, m);
  }

  slotCenter(slotId: string): THREE.Vector3 | null {
    const slot = this.slots.get(slotId);
    if (!slot) return null;
    return this.toWorld(boundsCenter(boundsOf(slot.def.shape.outer)), this.tileTop);
  }

  /** Lights up the slot a pending cut would fill (grade colours come from the theme). */
  highlightSlot(slotId: string | null, color: THREE.ColorRepresentation | null = null): void {
    for (const [id, view] of this.slots) {
      const on = id === slotId;
      view.marker.material.uniforms.uGlow.value = on ? 1 : 0;
      if (on && color !== null) (view.marker.material.uniforms.uGlowColor.value as THREE.Color).set(color);
    }
  }

  /** Puts a landed piece into the room and retires the slot marker. */
  attachPlaced(slotId: string, piece: PieceMesh, placement: Placement): void {
    const slot = this.slots.get(slotId);
    if (slot) {
      slot.marker.visible = false;
      if (slot.tint) slot.tint.visible = false;
    }
    piece.removeFromParent();
    piece.position.set(placement.offset.x, 0, -placement.offset.y);
    piece.rotation.set(0, (placement.turns * Math.PI) / 2, 0);
    piece.scale.setScalar(1);
    piece.setLift(0, this.scale);
    piece.setWorldScale(this.scale);
    piece.shadow.visible = false;
    this.group.add(piece);
    this.placed.set(slotId, piece);
  }

  /** A "good" fit leaves a hairline gap: grout closes it right away for that slot. */
  addGroutPatch(slot: SlotDef): void {
    const geometry = flatShape(slot.shape, this.tileTop * 0.62);
    const mesh = new THREE.Mesh(geometry, this.grout.material);
    mesh.renderOrder = 3;
    this.track(geometry);
    this.groutPatches.add(mesh);
  }

  placedPiece(slotId: string): PieceMesh | undefined {
    return this.placed.get(slotId);
  }

  /** 0 = no grout, 1 = whole floor grouted. Drives the finale's flood animation. */
  setGroutProgress(t: number): void {
    const corners = [this.frameBounds.minX, this.frameBounds.maxX].flatMap((x) =>
      [this.frameBounds.minY, this.frameBounds.maxY].map((y) => this.toWorld({ x, y })),
    );
    const fronts = corners.map((c) => c.x - c.z * 0.5);
    const lo = Math.min(...fronts) - 0.2;
    const hi = Math.max(...fronts) + 0.2;
    this.grout.visible = t > 0;
    this.grout.material.uniforms.uReveal.value = lo + (hi - lo) * t;
  }

  /** Sweep line range in world units for the finale shine, along x - 0.6 z. */
  sweepRange(): [number, number] {
    const pts = this.framePoints().map((p) => p.x - p.z * 0.6);
    return [Math.min(...pts) - 0.6, Math.max(...pts) + 0.6];
  }

  dispose(): void {
    for (const piece of this.placed.values()) piece.dispose();
    this.placed.clear();
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }

  private track(...items: { dispose(): void }[]): void {
    this.disposables.push(...items);
  }

  private mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    renderOrder = 0,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = renderOrder;
    this.track(geometry, ...(Array.isArray(material) ? material : [material]));
    this.group.add(mesh);
    return mesh;
  }

  private outlined(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): void {
    this.mesh(geometry, material, 2);
    const hull = outlineGeometry(geometry);
    this.mesh(hull, createOutlineMaterial(theme().outline.width * 0.8), 1);
  }

  /** Soft shadow under the diorama so it sits on the backdrop instead of floating. */
  private buildGroundShadow(): void {
    const b = this.frameBounds;
    const c = boundsCenter(b);
    const g = new THREE.PlaneGeometry((b.maxX - b.minX) * 1.25, (b.maxY - b.minY) * 1.3);
    g.rotateX(-Math.PI / 2);
    g.translate(c.x + 0.15, -PLINTH_DEPTH - 0.02, -c.y + 0.25);
    this.mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: blobShadowTexture(),
        transparent: true,
        opacity: GROUND_SHADOW_OPACITY,
        depthWrite: false,
      }),
    );
  }

  private buildPlinth(plinthRing: Ring): void {
    const t = theme();
    const wall = t.wall[this.level.roomKind];
    const shape = new THREE.Shape(plinthRing.map((p) => new THREE.Vector2(p.x, p.y)));
    for (const o of this.level.room.obstacles) {
      if (o.kind !== 'pool') continue;
      shape.holes.push(new THREE.Path(o.shape.outer.map((p) => new THREE.Vector2(p.x, p.y))));
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: PLINTH_DEPTH,
      bevelEnabled: false,
      curveSegments: 1,
    });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, -PLINTH_DEPTH, 0);
    const screed = createToonMaterial({ color: t.floor.screed, gloss: 0, rim: 0.1 });
    const side = createToonMaterial({ color: wall.trim, gloss: 0.4 });
    this.mesh(geometry, [screed, side]);
  }

  private buildWalls(outline: Ring, plinthRing: Ring): void {
    const t = theme();
    const colors = t.wall[this.level.roomKind];
    const tex = wallTileTexture();
    const cap = createToonMaterial({ color: colors.trim, gloss: 0.5 });
    const face = createToonMaterial({ color: colors.wall, map: tex, gloss: 0.35 });
    this.track(cap, face);
    const geometries: THREE.BufferGeometry[] = [];
    const n = outline.length;
    let windowPlaced = false;
    for (let i = 0; i < n; i++) {
      const a = outline[i];
      const b = outline[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      const nx = (b.y - a.y) / len;
      const ny = -(b.x - a.x) / len;
      const back = ny > BACK_WALL_NORMAL;
      const height = back ? BACK_WALL_HEIGHT : LOW_WALL_HEIGHT;
      const quad: Shape = { outer: [a, plinthRing[i], plinthRing[(i + 1) % n], b].reverse(), holes: [] };
      const g = extrudeShape(quad, { height, bevel: 0.02 });
      // Wall-tile UVs: along the wall and up it, one texture repeat per tile unit.
      const pos = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      const dx = (b.x - a.x) / len;
      const dy = (b.y - a.y) / len;
      for (let k = 0; k < pos.count; k++) {
        const px = pos.getX(k) - a.x;
        const py = -pos.getZ(k) - a.y;
        const along = px * dx + py * dy;
        const across = px * nx + py * ny;
        uv.setXY(k, along + across, pos.getY(k) * 1.0);
      }
      geometries.push(g);
      if (back && len >= WINDOW_MIN_WALL && !windowPlaced) {
        windowPlaced = true;
        this.buildWindow(a, b, len);
      }
    }
    const merged = mergeByGroups(geometries);
    for (const g of geometries) g.dispose();
    const mesh = new THREE.Mesh(merged, [cap, face]);
    this.track(merged);
    this.group.add(mesh);
  }

  /** A cheerful window on the first long back wall, so the room reads as a room. */
  private buildWindow(a: Vec2, b: Vec2, len: number): void {
    const props = theme().props;
    const width = Math.min(1.3, len * 0.4);
    const height = 0.5;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const frame = new RoundedBoxGeometry(width + 0.12, height + 0.12, 0.05, 2, 0.04);
    const glass = new RoundedBoxGeometry(width, height, 0.06, 2, 0.03);
    const bar = new THREE.BoxGeometry(0.04, height, 0.07);
    const place = (g: THREE.BufferGeometry, z: number): void => {
      g.rotateY(-angle);
      g.translate(mid.x, BACK_WALL_HEIGHT * 0.58, -mid.y + z);
    };
    place(frame, 0.01);
    place(glass, 0.02);
    place(bar, 0.03);
    this.mesh(frame, createToonMaterial({ color: '#ffffff', gloss: 0.4 }), 2);
    this.mesh(glass, createToonMaterial({ color: props.window, gloss: 1, rim: 0.8 }), 2);
    this.mesh(bar, createToonMaterial({ color: '#ffffff' }), 2);
  }

  private buildFloorTiles(): void {
    const look = { pattern: this.pattern, material: 'ceramic' as const, thickness: 'standard' as const };
    const height = tileHeight(look);
    const bevel = theme().tile.bevel;
    const build = (tiles: readonly TileDef[]): THREE.BufferGeometry | null => {
      const geometries = tiles.map((tile) =>
        extrudeShape(tile.shape, { height, bevel: safeBevel(tile.shape, bevel), uvOrigin: tile.cellOrigin }),
      );
      if (geometries.length === 0) return null;
      const merged = mergeByGroups(geometries);
      for (const g of geometries) g.dispose();
      return merged;
    };
    const plain = build(this.level.tiles.filter((t) => !t.accent));
    if (plain) this.mesh(plain, tileMaterials(look), 2);
    // Octagon diamonds and cabochon discs: small glazed insets in a deep contrasting colour.
    const accents = build(this.level.tiles.filter((t) => t.accent));
    if (accents) {
      const color = this.level.tiling === 'cabochon' ? palette.turquoiseDeep : palette.cobalt;
      this.mesh(
        accents,
        [
          createToonMaterial({ color, gloss: 0.9 }),
          createToonMaterial({ color: palette.cobaltDeep, gloss: 0.3 }),
        ],
        2,
      );
    }
  }

  private buildObstacle(o: ObstacleDef): void {
    const t = theme();
    const props = t.props;
    switch (o.kind) {
      case 'column': {
        const g = extrudeShape(o.shape, { height: COLUMN_HEIGHT, bevel: 0.05, bevelSegments: 3 });
        this.outlined(g, [
          createToonMaterial({ color: props.stone }),
          createToonMaterial({ color: props.column }),
        ]);
        break;
      }
      case 'beam': {
        const wall = t.wall[this.level.roomKind];
        const onBackWall = boundsOf(o.shape.outer).maxY >= this.level.room.bounds.maxY - 1e-6;
        const height = onBackWall ? BEAM_HEIGHT : BEAM_CUTAWAY_HEIGHT;
        const g = extrudeShape(o.shape, { height, bevel: 0.03, bevelSegments: 2 });
        this.outlined(g, [
          createToonMaterial({ color: wall.trim, gloss: 0.5 }),
          createToonMaterial({ color: props.beam, gloss: 0.25, rim: 0.2 }),
        ]);
        break;
      }
      case 'box': {
        const wall = t.wall[this.level.roomKind];
        const g = extrudeShape(o.shape, { height: BOX_HEIGHT, bevel: 0.04 });
        this.outlined(g, [
          createToonMaterial({ color: wall.trim }),
          createToonMaterial({ color: wall.wall, map: wallTileTexture() }),
        ]);
        break;
      }
      case 'stone': {
        const g = extrudeShape(o.shape, { height: STONE_HEIGHT, bevel: 0.06, bevelSegments: 3 });
        this.outlined(g, [
          createToonMaterial({ color: props.stone, gloss: 0.8 }),
          createToonMaterial({ color: '#d9cfbf' }),
        ]);
        break;
      }
      case 'pool': {
        const water = flatShape(o.shape, POOL_WATER_Y);
        this.mesh(water, createWaterMaterial(props.water, props.waterDeep));
        break;
      }
      case 'fountain':
        this.buildFountain(o);
        break;
      case 'pipe':
      case 'drain':
        this.buildPipe(o);
        break;
    }
  }

  private buildFountain(o: ObstacleDef): void {
    const props = theme().props;
    const ring = ccw(o.shape.outer);
    const inner = offsetRing(ring, -0.14);
    const rim: Shape = { outer: ring, holes: [withWinding(inner, false)] };
    const g = extrudeShape(rim, { height: 0.3, bevel: 0.04 });
    this.outlined(g, [
      createToonMaterial({ color: props.stone, gloss: 0.7 }),
      createToonMaterial({ color: '#d8cdb9' }),
    ]);
    this.mesh(
      flatShape({ outer: inner, holes: [] }, 0.22),
      createWaterMaterial(props.water, props.waterDeep),
    );
    if (o.circle) {
      const spout = new THREE.CylinderGeometry(0.09, 0.14, 0.5, 16);
      spout.translate(o.circle.center.x, 0.25, -o.circle.center.y);
      this.mesh(spout, createToonMaterial({ color: props.stone }), 2);
      const bowl = new THREE.SphereGeometry(0.16, 16, 10);
      bowl.translate(o.circle.center.x, 0.54, -o.circle.center.y);
      this.mesh(bowl, createToonMaterial({ color: props.water, gloss: 1 }), 2);
    }
  }

  private buildPipe(o: ObstacleDef): void {
    const props = theme().props;
    if (!o.circle) return;
    const { center, radius } = o.circle;
    if (o.kind === 'drain') {
      const plate = new THREE.CylinderGeometry(radius, radius, 0.02, 24);
      plate.translate(center.x, 0.01, -center.y);
      this.mesh(plate, createToonMaterial({ color: props.metal, gloss: 0.9 }), 2);
      const grate = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.022, 24);
      grate.translate(center.x, 0.012, -center.y);
      this.mesh(grate, createToonMaterial({ color: '#4b5263', gloss: 0 }), 2);
      return;
    }
    const pipe = new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, 0.28, 24);
    pipe.translate(center.x, 0.14, -center.y);
    this.mesh(pipe, createToonMaterial({ color: props.pipe, gloss: 0.9 }), 2);
    const hole = new THREE.CircleGeometry(radius * 0.6, 20);
    hole.rotateX(-Math.PI / 2);
    hole.translate(center.x, 0.281, -center.y);
    this.mesh(hole, createToonMaterial({ color: '#2c3040', gloss: 0 }), 2);
  }

  private buildAo(outline: Ring): void {
    const material = createAoMaterial();
    const geometries = [ribbonGeometry(outline, AO_WIDTH, this.tileTop + 0.004)];
    for (const o of this.level.room.obstacles) {
      if (o.kind === 'drain' || o.kind === 'pipe') continue;
      geometries.push(ribbonGeometry(ccw(o.shape.outer), -OBSTACLE_AO_WIDTH, this.tileTop + 0.004));
    }
    for (const g of geometries) this.mesh(g, material, 4);
  }

  private buildSlot(slot: SlotDef): void {
    const t = theme();
    const material = createSlotMarkerMaterial(t.floor.slotLine, t.floor.slotGlow);
    const rings = [ccw(slot.shape.outer), ...slot.shape.holes.map((h) => withWinding(h, true))];
    const geometries = rings.map((r, i) =>
      ribbonGeometry(r, i === 0 ? SLOT_MARKER_WIDTH : -SLOT_MARKER_WIDTH, 0.006),
    );
    const merged = mergeByGroups(
      geometries.map((g) => g.toNonIndexed()),
      1,
    );
    for (const g of geometries) g.dispose();
    const marker = this.mesh(merged, material, 5) as THREE.Mesh<THREE.BufferGeometry, FxMaterial>;
    let tint: THREE.Mesh | null = null;
    if (slot.material === 'glass' || slot.thickness === 'thick') {
      const color = slot.material === 'glass' ? t.tile.glass : t.tile.thickBody;
      tint = this.mesh(
        flatShape(slot.shape, 0.004),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }),
        4,
      );
    }
    this.slots.set(slot.id, { def: slot, marker, tint });
  }
}
