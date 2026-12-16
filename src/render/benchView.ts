import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Bounds } from '../geometry/bounds';
import { boundsCenter, boundsHeight, boundsWidth } from '../geometry/bounds';
import { pointInShape, shapeBounds } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';
import type { Animator } from './anim';
import { ease } from './anim';
import type { PieceMesh } from './pieceMesh';
import { blobShadowTexture, cuttingMatTexture, woodTexture } from './textures';
import { theme } from './theme';
import { createToonMaterial } from './toonMaterial';

/** Workbench layout in bench-local units (the bench group sits at the stage origin). */
const TABLE = { width: 6.9, depth: 4.4, height: 0.42, radius: 0.16 } as const;
const ACTIVE = { x: 0, z: 1.45, width: 4.7, depth: 2.25, maxScale: 1.95 } as const;
const MAT = { width: 5.6, depth: 2.75 } as const;
const TRAY = {
  z: 3.45,
  /** The three usual places; with more spare pieces the tray is shared out evenly instead. */
  xs: [-2.45, -0.75, 0.95] as const,
  width: 1.45,
  depth: 0.72,
  maxScale: 0.75,
  /** Room for spares left of the queue stack, used when there are more than three. */
  minX: -3.15,
  maxX: 2.05,
  gap: 0.16,
} as const;
const QUEUE = { x: 2.6, z: 3.45, size: 0.62 } as const;
const MAX_QUEUE_SHOWN = 3;
/** Extra reach around tray pieces for taps, in bench units. */
const TAP_MARGIN = 0.28;

/**
 * Centre and usable width of tray place `index` out of `count`. Up to three spares use the fixed
 * places; more share the tray evenly so that no two pieces ever sit on top of each other.
 */
export function trayPlace(index: number, count: number): { x: number; width: number } {
  if (count <= TRAY.xs.length) return { x: TRAY.xs[Math.min(index, TRAY.xs.length - 1)], width: TRAY.width };
  const step = (TRAY.maxX - TRAY.minX) / count;
  return { x: TRAY.minX + step * (Math.min(index, count - 1) + 0.5), width: step - TRAY.gap };
}

export interface BenchFrame {
  readonly position: THREE.Vector3;
  readonly scale: number;
}

/** An offcut whose bounds are at most this share of its slab's (both ways) gets its own frame. */
const ZOOM_SHARE = 0.6;
const ZOOM_PAD = 0.18;
const ZOOM_MAX_SCALE = 3.1;

/**
 * How the active piece is framed on the mat. Normally on its whole raw slab, so the ruler does not
 * jump between cuts; a small offcut is framed on itself instead, centred and zoomed in, so precise
 * little cuts stay comfortable.
 */
export function activeFrame(slab: Bounds, own: Bounds): { frameBounds: Bounds; frameMaxScale?: number } {
  const small =
    boundsWidth(own) <= boundsWidth(slab) * ZOOM_SHARE &&
    boundsHeight(own) <= boundsHeight(slab) * ZOOM_SHARE;
  if (!small) return { frameBounds: slab };
  const pad = Math.max(boundsWidth(own), boundsHeight(own)) * ZOOM_PAD;
  return {
    frameBounds: { minX: own.minX - pad, minY: own.minY - pad, maxX: own.maxX + pad, maxY: own.maxY + pad },
    frameMaxScale: ZOOM_MAX_SCALE,
  };
}

export interface BenchPiece {
  readonly id: string;
  readonly mesh: PieceMesh;
  /** Bounds the active view is framed on: the whole raw slab, so pieces do not jump between cuts. */
  readonly frameBounds: Bounds;
  /** Zoom cap for the active frame; small offcuts are allowed to come closer than whole slabs. */
  readonly frameMaxScale?: number;
}

/**
 * The workbench: a wooden table with a cutting mat. The active piece lies big on the mat and is
 * cut there; up to three spare pieces rest small on the front edge; queued slabs wait stacked.
 */
export class BenchView {
  readonly group = new THREE.Group();
  readonly matTop = 0.004;
  private readonly mat: THREE.Mesh<THREE.PlaneGeometry, THREE.Material>;
  private readonly queueStack = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private pieces: BenchPiece[] = [];
  private readonly frames = new Map<string, BenchFrame>();
  private readonly queueMaterial = createToonMaterial({ color: theme().tile.body, gloss: 0.4 });
  private activeId: string | null = null;

  constructor() {
    const t = theme().bench;
    const table = new RoundedBoxGeometry(TABLE.width, TABLE.height, TABLE.depth, 3, TABLE.radius);
    table.translate(0, -TABLE.height / 2, TABLE.depth / 2 - 0.1);
    const wood = createToonMaterial({ color: '#ffffff', map: woodTexture(t.top, t.edge), gloss: 0.25 });
    const tableMesh = new THREE.Mesh(table, wood);
    this.disposables.push(table, wood);

    const matGeometry = new THREE.PlaneGeometry(MAT.width, MAT.depth);
    matGeometry.rotateX(-Math.PI / 2);
    matGeometry.translate(ACTIVE.x, this.matTop, ACTIVE.z);
    const matMaterial = createToonMaterial({
      color: '#ffffff',
      map: cuttingMatTexture(t.mat, '#dff5ea'),
      gloss: 0.05,
      rim: 0,
    });
    this.mat = new THREE.Mesh(matGeometry, matMaterial);
    this.disposables.push(matGeometry, matMaterial);

    const trayGeometry = new RoundedBoxGeometry(TABLE.width - 0.5, 0.05, 1.05, 2, 0.04);
    trayGeometry.translate(0, 0.0, TRAY.z);
    const trayMaterial = createToonMaterial({ color: t.edge, gloss: 0.1 });
    const tray = new THREE.Mesh(trayGeometry, trayMaterial);
    tray.position.y = -0.02;
    this.disposables.push(trayGeometry, trayMaterial);

    const shadowGeometry = new THREE.PlaneGeometry(TABLE.width * 1.2, TABLE.depth * 1.35);
    shadowGeometry.rotateX(-Math.PI / 2);
    shadowGeometry.translate(0.2, -TABLE.height - 0.02, TABLE.depth / 2 + 0.25);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: blobShadowTexture(),
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.disposables.push(shadowGeometry, shadowMaterial);

    this.group.add(
      new THREE.Mesh(shadowGeometry, shadowMaterial),
      tableMesh,
      tray,
      this.mat,
      this.queueStack,
    );
  }

  layout(origin: THREE.Vector3): void {
    this.group.position.copy(origin);
    this.group.updateMatrixWorld(true);
  }

  /** World-space points that must stay on screen. */
  framePoints(): THREE.Vector3[] {
    const pts: THREE.Vector3[] = [];
    const z0 = -0.1;
    const z1 = TABLE.depth - 0.1;
    for (const x of [-TABLE.width / 2, TABLE.width / 2]) {
      for (const z of [z0, z1])
        pts.push(new THREE.Vector3(x, z === z1 ? -TABLE.height : 0, z).applyMatrix4(this.group.matrixWorld));
    }
    return pts;
  }

  /** Bench-local transform that shows a piece in the active spot or in a tray place. */
  frameFor(
    place: 'active' | number,
    bounds: Bounds,
    trayCount: number = TRAY.xs.length,
    maxScale: number = ACTIVE.maxScale,
  ): BenchFrame {
    const w = Math.max(boundsWidth(bounds), 0.05);
    const d = Math.max(boundsHeight(bounds), 0.05);
    const c = boundsCenter(bounds);
    if (place === 'active') {
      const scale = Math.min(maxScale, ACTIVE.width / w, ACTIVE.depth / d);
      return {
        position: new THREE.Vector3(ACTIVE.x - c.x * scale, this.matTop, ACTIVE.z + c.y * scale),
        scale,
      };
    }
    const { x, width } = trayPlace(place, trayCount);
    const scale = Math.min(TRAY.maxScale, width / w, TRAY.depth / d);
    return { position: new THREE.Vector3(x - c.x * scale, 0.012, TRAY.z + c.y * scale), scale };
  }

  get activePiece(): BenchPiece | null {
    return this.pieces.find((p) => p.id === this.activeId) ?? null;
  }

  get all(): readonly BenchPiece[] {
    return this.pieces;
  }

  /** The frame a piece was given by the last arrange call. */
  frameOf(id: string): BenchFrame | null {
    return this.frames.get(id) ?? null;
  }

  /**
   * Arranges pieces: the active one on the mat, the rest in the tray in bench order. Pieces that
   * are new to the bench are added; ones no longer listed are left to the caller (they fly away).
   */
  arrange(
    pieces: readonly BenchPiece[],
    activeId: string | null,
    animator: Animator | null,
    duration = 0.32,
    skip: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    this.pieces = [...pieces];
    this.frames.clear();
    this.activeId = activeId && pieces.some((p) => p.id === activeId) ? activeId : (pieces[0]?.id ?? null);
    const jobs: Promise<void>[] = [];
    const trayCount = this.pieces.length - (this.activeId ? 1 : 0);
    let tray = 0;
    for (const piece of this.pieces) {
      const isActive = piece.id === this.activeId;
      const frame = isActive
        ? this.frameFor('active', piece.frameBounds, trayCount, piece.frameMaxScale)
        : this.frameFor(tray++, shapeBounds(piece.mesh.shape), trayCount);
      this.frames.set(piece.id, frame);
      const mesh = piece.mesh;
      if (mesh.parent !== this.group) {
        this.group.attach(mesh);
      }
      mesh.setWorldScale(frame.scale * this.group.scale.x);
      if (skip.has(piece.id)) continue;
      if (!animator || duration <= 0) {
        mesh.position.copy(frame.position);
        mesh.scale.setScalar(frame.scale);
        mesh.rotation.set(0, 0, 0);
        continue;
      }
      const from = mesh.position.clone();
      const fromScale = mesh.scale.x;
      const fromRot = mesh.rotation.y;
      jobs.push(
        animator.tween({ duration, ease: ease.outBack, owner: mesh }, (k) => {
          mesh.position.lerpVectors(from, frame.position, k);
          mesh.scale.setScalar(fromScale + (frame.scale - fromScale) * k);
          mesh.rotation.y = fromRot * (1 - k);
        }),
      );
    }
    this.updateMat();
    return Promise.all(jobs).then(() => undefined);
  }

  /** Shows up to three waiting slabs as a little stack; the HUD shows the exact count. */
  setQueue(count: number): void {
    for (const child of [...this.queueStack.children]) {
      child.removeFromParent();
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    }
    const shown = Math.min(count, MAX_QUEUE_SHOWN);
    const material = this.queueMaterial;
    for (let i = 0; i < shown; i++) {
      const g = new RoundedBoxGeometry(QUEUE.size, 0.06, QUEUE.size, 2, 0.02);
      const mesh = new THREE.Mesh(g, material);
      mesh.position.set(QUEUE.x + i * 0.03, 0.04 + i * 0.07, QUEUE.z - i * 0.02);
      mesh.rotation.y = (i - 1) * 0.08;
      this.queueStack.add(mesh);
    }
  }

  /**
   * Which bench piece a world point touches, preferring the active one. Spare pieces get a little
   * extra reach for taps, but never upward past the tray's edge: a cut line that starts just off
   * the slab must not pick up a spare piece lying below the mat.
   */
  pieceAt(world: THREE.Vector3): BenchPiece | null {
    const local = this.group.worldToLocal(world.clone());
    const aboveTray = local.z < TRAY.z - TRAY.depth / 2;
    let best: { piece: BenchPiece; d: number } | null = null;
    for (const piece of this.pieces) {
      const p = this.toPieceLocal(piece.mesh, world);
      if (pointInShape(p, piece.mesh.shape)) return piece;
      if (piece.id === this.activeId || aboveTray) continue;
      const b = shapeBounds(piece.mesh.shape);
      const margin = TAP_MARGIN / (piece.mesh.scale.x * this.group.scale.x);
      const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX);
      const dy = Math.max(b.minY - p.y, 0, p.y - b.maxY);
      const d = Math.hypot(dx, dy);
      if (d <= margin && (!best || d < best.d)) best = { piece, d };
    }
    return best?.piece ?? null;
  }

  /** A world point in a piece's own plane frame. */
  toPieceLocal(mesh: PieceMesh, world: THREE.Vector3): Vec2 {
    const v = mesh.worldToLocal(world.clone());
    return { x: v.x, y: -v.z };
  }

  /** A plane-frame point of a piece in world space, at the piece's top surface. */
  pieceToWorld(mesh: PieceMesh, p: Vec2, lift = 0): THREE.Vector3 {
    return mesh.localToWorld(new THREE.Vector3(p.x, mesh.height + lift, -p.y));
  }

  /** World height of the active piece's top face, where finger rays are intersected. */
  activeTopY(): number {
    const active = this.activePiece;
    if (!active) return this.group.position.y + this.matTop;
    return this.pieceToWorld(active.mesh, { x: 0, y: 0 }).y;
  }

  dispose(): void {
    this.setQueue(0);
    this.queueMaterial.dispose();
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }

  /** Keeps the mat's grid aligned to the active slab's ruler frame. */
  private updateMat(): void {
    const active = this.activePiece;
    const geometry = this.mat.geometry;
    const pos = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    const frame = active
      ? this.frameFor('active', active.frameBounds, TRAY.xs.length, active.frameMaxScale)
      : { position: new THREE.Vector3(), scale: 1 };
    for (let i = 0; i < pos.count; i++) {
      const bx = pos.getX(i);
      const bz = pos.getZ(i);
      uv.setXY(i, (bx - frame.position.x) / frame.scale, (frame.position.z - bz) / frame.scale);
    }
    uv.needsUpdate = true;
  }
}
