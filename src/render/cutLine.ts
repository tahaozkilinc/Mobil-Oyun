import * as THREE from 'three';
import type { Vec2 } from '../geometry/vec';
import { polylineStrip } from './builders';
import type { FxMaterial } from './fxMaterials';
import { createCutLineMaterial } from './fxMaterials';
import { theme } from './theme';

export type CutLineTone = keyof ReturnType<typeof theme>['cutLine'];

/**
 * The dashed cut preview, drawn in the active piece's own frame so it sits exactly on the slab.
 * Width is in world units and converted for the piece's current scale.
 */
export class CutLine {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, FxMaterial>;
  private key = '';

  constructor(private readonly worldWidth = 0.075) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), createCutLineMaterial(theme().cutLine.idle));
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** Re-parents into the piece and rebuilds only when the line actually changed. */
  show(
    parent: THREE.Object3D,
    points: readonly Vec2[],
    height: number,
    scale: number,
    tone: CutLineTone,
  ): void {
    if (this.mesh.parent !== parent) parent.add(this.mesh);
    (this.mesh.material.uniforms.uColor.value as THREE.Color).set(theme().cutLine[tone]);
    this.mesh.material.uniforms.uDash.value = 0.16 / scale;
    const key = `${scale.toFixed(4)}|${points.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(';')}`;
    this.mesh.visible = points.length >= 2;
    if (key === this.key || points.length < 2) return;
    this.key = key;
    const v3 = points.map((p) => new THREE.Vector3(p.x, height + 0.012, -p.y));
    this.mesh.geometry.dispose();
    this.mesh.geometry = polylineStrip(v3, this.worldWidth / scale);
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
