import * as THREE from 'three';
import type { Shape } from '../geometry/shape';
import { shapeBounds } from '../geometry/shape';
import { boundsCenter, boundsHeight, boundsWidth } from '../geometry/bounds';
import type { Vec2 } from '../geometry/vec';
import type { Material, Thickness } from '../levels/types';
import type { PatternId } from '../meta/patterns';
import { extrudeShape, outlineGeometry, remapUVs, safeBevel } from './builders';
import { patternTexture } from './patterns';
import { blobShadowTexture } from './textures';
import { theme } from './theme';
import type { ToonMaterial } from './toonMaterial';
import { createOutlineMaterial, createToonMaterial } from './toonMaterial';

export interface TileLook {
  readonly pattern: PatternId;
  readonly material: Material;
  readonly thickness: Thickness;
}

export function tileHeight(look: Pick<TileLook, 'material' | 'thickness'>): number {
  const t = theme().tile;
  if (look.material === 'glass') return t.thickness * 0.8;
  return look.thickness === 'thick' ? t.thickThickness : t.thickness;
}

/** The two materials of a tile: a face (pattern or glass) and a body for the bevel and sides. */
export function tileMaterials(look: TileLook): [ToonMaterial, ToonMaterial] {
  const t = theme().tile;
  if (look.material === 'glass') {
    const face = createToonMaterial({ color: t.glass, opacity: 0.62, gloss: 1, rim: 0.8 });
    const side = createToonMaterial({ color: t.glass, opacity: 0.75, gloss: 0.8 });
    return [face, side];
  }
  const thick = look.thickness === 'thick';
  const face = createToonMaterial({
    color: thick ? '#f3d2bd' : '#ffffff',
    map: patternTexture(look.pattern),
  });
  const side = createToonMaterial({ color: thick ? t.thickBody : t.body, gloss: 0.3 });
  return [face, side];
}

/**
 * One tile piece: glossy face, bevelled body, inked outline and a blob shadow. Geometry is in the
 * piece's own plane frame; the parent group decides where (bench or room) and at what scale.
 */
export class PieceMesh extends THREE.Group {
  readonly body: THREE.Mesh<THREE.BufferGeometry, ToonMaterial[]>;
  readonly outline: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly height: number;
  readonly center: Vec2;
  private readonly outlineWorldWidth = theme().outline.width;

  constructor(
    readonly shape: Shape,
    readonly look: TileLook,
    uvOrigin: Vec2 = { x: 0, y: 0 },
  ) {
    super();
    this.height = tileHeight(look);
    const geometry = extrudeShape(shape, {
      height: this.height,
      bevel: safeBevel(shape, theme().tile.bevel),
      uvOrigin,
    });
    this.body = new THREE.Mesh(geometry, tileMaterials(look));
    this.body.renderOrder = 2;
    const outlineMaterial = createOutlineMaterial();
    this.outline = new THREE.Mesh(outlineGeometry(geometry), outlineMaterial);
    this.outline.renderOrder = 1;

    const b = shapeBounds(shape);
    this.center = boundsCenter(b);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: blobShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.scale.set(boundsWidth(b) * 1.25 + 0.15, boundsHeight(b) * 1.25 + 0.15, 1);
    this.shadow.position.set(this.center.x, 0.003, -this.center.y);
    this.shadow.renderOrder = 0;

    this.add(this.shadow, this.outline, this.body);
  }

  /** Keeps the ink line the same thickness on screen whatever the parent scale is. */
  setWorldScale(scale: number): void {
    this.outline.material.uniforms.uWidth.value = this.outlineWorldWidth / Math.max(scale, 1e-3);
  }

  set flash(value: number) {
    for (const m of this.body.material) m.uniforms.uFlash.value = value;
  }

  setFlashColor(color: THREE.ColorRepresentation): void {
    for (const m of this.body.material) m.uniforms.uFlashColor.value.set(color);
  }

  set opacity(value: number) {
    const glass = this.look.material === 'glass';
    for (const m of this.body.material) {
      m.uniforms.uOpacity.value = glass ? Math.min(value, 0.7) : value;
      m.transparent = glass || value < 1;
    }
    this.outline.material.uniforms.uOpacity.value = value;
    this.outline.material.transparent = value < 1;
    this.shadow.material.opacity = 0.8 * value;
  }

  /** Lifts the piece while leaving its shadow on the ground, which sells the hop. */
  setLift(lift: number, scale: number): void {
    this.body.position.y = lift;
    this.outline.position.y = lift;
    const k = 1 / (1 + lift * scale * 0.6);
    this.shadow.scale.x = Math.abs(this.shadow.scale.x);
    this.shadow.material.opacity = 0.8 * k;
  }

  /** Re-maps the face pattern, e.g. so a placed tile continues the floor pattern of its slot. */
  alignPattern(map: (p: Vec2) => Vec2): void {
    remapUVs(this.body.geometry, map);
  }

  override dispose(): void {
    super.dispose();
    this.body.geometry.dispose();
    for (const m of this.body.material) m.dispose();
    this.outline.geometry.dispose();
    this.outline.material.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.removeFromParent();
  }
}
