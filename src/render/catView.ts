import * as THREE from 'three';
import type { Vec2 } from '../geometry/vec';
import type { Animator } from './anim';
import { ease, hop } from './anim';
import { theme } from './theme';
import { createOutlineMaterial, createToonMaterial } from './toonMaterial';

/**
 * The customer's cat: a round cartoon cat that strolls onto a gap and naps there, blocking it for a
 * while. Built from a handful of spheres and cones, in room-plane units.
 */
export class CatView {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly tail: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private sleeping = false;

  constructor() {
    const p = theme().props;
    const fur = createToonMaterial({ color: p.cat, gloss: 0.2 });
    const dark = createToonMaterial({ color: p.catDark, gloss: 0.1 });
    const white = createToonMaterial({ color: '#fff6ea', gloss: 0.2 });
    const ink = createToonMaterial({ color: '#23263a', gloss: 0.8 });
    const outline = createOutlineMaterial(0.02);
    this.disposables.push(fur, dark, white, ink, outline);

    const add = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      pos: [number, number, number],
      scale: [number, number, number] = [1, 1, 1],
      withOutline = true,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...pos);
      mesh.scale.set(...scale);
      this.body.add(mesh);
      if (withOutline) {
        const hull = new THREE.Mesh(geometry, outline);
        hull.position.copy(mesh.position);
        hull.scale.copy(mesh.scale);
        this.body.add(hull);
      }
      this.disposables.push(geometry);
      return mesh;
    };
    add(new THREE.SphereGeometry(0.22, 18, 12), fur, [0, 0.17, 0], [1, 0.75, 1.35]);
    add(new THREE.SphereGeometry(0.12, 14, 10), white, [0, 0.13, -0.14], [1, 0.7, 1.2], false);
    add(new THREE.SphereGeometry(0.15, 18, 12), fur, [0, 0.33, 0.22]);
    add(new THREE.ConeGeometry(0.055, 0.11, 10), dark, [-0.08, 0.47, 0.22]);
    add(new THREE.ConeGeometry(0.055, 0.11, 10), dark, [0.08, 0.47, 0.22]);
    add(new THREE.SphereGeometry(0.022, 8, 6), ink, [-0.055, 0.35, 0.35], [1, 1, 1], false);
    add(new THREE.SphereGeometry(0.022, 8, 6), ink, [0.055, 0.35, 0.35], [1, 1, 1], false);
    add(new THREE.SphereGeometry(0.018, 8, 6), dark, [0, 0.31, 0.37], [1, 0.7, 1], false);
    this.tail = add(new THREE.CapsuleGeometry(0.035, 0.26, 4, 8), dark, [0, 0.2, -0.32]);
    this.tail.rotation.x = -1.0;
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 20),
      new THREE.MeshBasicMaterial({ color: '#1c1a33', transparent: true, opacity: 0.25, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.075;
    shadow.scale.set(1, 1.3, 1);
    this.disposables.push(shadow.geometry, shadow.material);
    this.group.add(shadow, this.body);
    this.group.visible = false;
  }

  /** Strolls to a room-plane point with little hops; resolves on arrival. */
  async walkTo(target: Vec2, animator: Animator, floorY: number): Promise<void> {
    this.sleeping = false;
    const from = this.group.visible
      ? this.group.position.clone()
      : new THREE.Vector3(target.x - 2, floorY, -target.y + 1.5);
    this.group.visible = true;
    const to = new THREE.Vector3(target.x, floorY, -target.y);
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    this.body.rotation.y = heading;
    const distance = from.distanceTo(to);
    const hops = Math.max(2, Math.round(distance / 0.35));
    await animator.tween({ duration: 0.25 * hops, ease: ease.inOutSine, owner: this }, (k) => {
      this.group.position.lerpVectors(from, to, k);
      this.body.position.y = hop((k * hops) % 1) * 0.08;
    });
    this.body.position.y = 0;
    this.body.rotation.y = Math.PI * 0.85;
    this.sleeping = true;
  }

  hide(): void {
    this.group.visible = false;
    this.sleeping = false;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.time += dt;
    this.tail.rotation.z = Math.sin(this.time * (this.sleeping ? 1.2 : 5)) * 0.4;
    const breathe = this.sleeping ? 1 + Math.sin(this.time * 2) * 0.03 : 1;
    this.body.scale.set(breathe, 1 / breathe, breathe);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
