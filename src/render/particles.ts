import * as THREE from 'three';
import { sparkTexture } from './textures';

export interface BurstOptions {
  readonly at: THREE.Vector3;
  readonly count: number;
  readonly colors: readonly THREE.ColorRepresentation[];
  /** Initial speed range in world units per second. */
  readonly speed?: readonly [number, number];
  /** Upward bias added to every particle. */
  readonly up?: number;
  /** Half-angle of the emission cone around +Y in radians (PI = all directions). */
  readonly spread?: number;
  readonly gravity?: number;
  readonly drag?: number;
  readonly life?: readonly [number, number];
  readonly size?: readonly [number, number];
  /** Optional emission line: particles start spread along at..to. */
  readonly to?: THREE.Vector3;
}

/**
 * One pooled Points mesh for every effect (dust, sparks, sparkles): a fixed buffer, one draw call,
 * no allocation per burst. When full, the oldest particles are recycled.
 */
export class ParticlePool {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly gravity: Float32Array;
  private readonly drag: Float32Array;
  private readonly baseSize: Float32Array;
  private cursor = 0;
  private alive = 0;
  private readonly tmp = new THREE.Color();

  constructor(readonly capacity = 600) {
    this.position = new Float32Array(capacity * 3);
    this.color = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.velocity = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.baseSize = new Float32Array(capacity);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage),
    );
    geometry.setAttribute('color', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uScale / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor, a);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uMap: { value: sparkTexture() }, uScale: { value: 300 } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  /** Point sizes are in world units; this converts them to pixels for the current viewport. */
  setViewportHeight(pixels: number, fovDeg: number): void {
    this.points.material.uniforms.uScale.value = pixels / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  burst(o: BurstOptions): void {
    const [s0, s1] = o.speed ?? [1, 2.5];
    const [l0, l1] = o.life ?? [0.4, 0.9];
    const [z0, z1] = o.size ?? [0.06, 0.12];
    const spread = o.spread ?? Math.PI / 3;
    for (let n = 0; n < o.count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const t = Math.random();
      const start = o.to ? o.at.clone().lerp(o.to, t) : o.at;
      this.position.set([start.x, start.y, start.z], i * 3);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * spread;
      const speed = s0 + Math.random() * (s1 - s0);
      this.velocity.set(
        [
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + (o.up ?? 0),
          Math.sin(phi) * Math.sin(theta) * speed,
        ],
        i * 3,
      );
      this.tmp.set(o.colors[n % o.colors.length]);
      this.color.set([this.tmp.r, this.tmp.g, this.tmp.b], i * 3);
      this.maxLife[i] = l0 + Math.random() * (l1 - l0);
      if (this.life[i] <= 0) this.alive++;
      this.life[i] = this.maxLife[i];
      this.gravity[i] = o.gravity ?? 6;
      this.drag[i] = o.drag ?? 2;
      this.baseSize[i] = z0 + Math.random() * (z1 - z0);
    }
    this.alive = Math.min(this.alive, this.capacity);
  }

  update(dt: number): void {
    if (this.alive <= 0) return;
    let alive = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) {
        this.size[i] = 0;
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.size[i] = 0;
        this.alpha[i] = 0;
        continue;
      }
      alive++;
      const k = Math.exp(-this.drag[i] * dt);
      const j = i * 3;
      this.velocity[j] *= k;
      this.velocity[j + 1] = this.velocity[j + 1] * k - this.gravity[i] * dt;
      this.velocity[j + 2] *= k;
      this.position[j] += this.velocity[j] * dt;
      this.position[j + 1] += this.velocity[j + 1] * dt;
      this.position[j + 2] += this.velocity[j + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.min(1, t * 2.5);
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * t);
    }
    this.alive = alive;
    const g = this.points.geometry;
    for (const name of ['position', 'color', 'size', 'alpha']) g.getAttribute(name).needsUpdate = true;
  }

  get activeCount(): number {
    return this.alive;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
