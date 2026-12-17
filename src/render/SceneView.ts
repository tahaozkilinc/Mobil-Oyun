import * as THREE from 'three';
import { Animator } from './anim';
import type { CameraPose, Margins } from './cameraFit';
import { fitCamera, place } from './cameraFit';
import { timeUniform } from './fxMaterials';
import { ParticlePool } from './particles';
import { syncLightUniforms } from './toonMaterial';

/** Camera tilt the game is designed around. */
export const CAMERA_PITCH_DEG = 55;
const FOV = 30;
const MAX_DPR = 2;
/** Phones with little memory or few cores start, and stay, at a lower resolution ceiling. */
const LOW_END_MAX_DPR = 1.5;
const LOW_END_MEMORY_GB = 3;
const LOW_END_CORES = 4;
const MIN_DPR = 1;

function isLowEndDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.deviceMemory ?? 8) <= LOW_END_MEMORY_GB || (nav.hardwareConcurrency || 8) <= LOW_END_CORES;
}

const lowEnd = typeof navigator !== 'undefined' && isLowEndDevice();
const dprCeiling = (): number => Math.min(window.devicePixelRatio || 1, lowEnd ? LOW_END_MAX_DPR : MAX_DPR);
/** Frame interval (ms) above which resolution is lowered (a missed 60 Hz frame). */
const SLOW_FRAME_MS = 21;
/** Per-frame CPU work (ms) below which resolution may climb back. */
const LIGHT_WORK_MS = 6;
const GOVERNOR_WINDOW_S = 2;
const MAX_FRAME_DT = 1 / 20;

export interface FrameStats {
  /** Exponential moving average of the time between frames, in ms. */
  readonly frameMs: number;
  /** Average CPU time spent in update + render, in ms. */
  readonly workMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly pixelRatio: number;
  readonly particles: number;
}

/**
 * Owns the WebGL renderer, the one scene and the camera. Content views (room, bench) add their
 * groups to `scene`; per-frame callbacks drive game logic; the animator and particle pool are shared.
 */
export class SceneView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  readonly animator = new Animator();
  readonly particles = new ParticlePool();
  readonly canvas: HTMLCanvasElement;
  private readonly listeners = new Set<(dt: number) => void>();
  private margins: Margins = { top: 64, bottom: 96, left: 8, right: 8 };
  private framePoints: THREE.Vector3[] = [];
  private pose: CameraPose = { target: new THREE.Vector3(), distance: 20 };
  private size = { width: 1, height: 1 };
  private last = 0;
  private dpr: number;
  private governorTime = 0;
  private governorSlow = 0;
  private readonly resizeObserver: ResizeObserver;
  private statsValue: FrameStats = {
    frameMs: 16.7,
    workMs: 0,
    drawCalls: 0,
    triangles: 0,
    pixelRatio: 1,
    particles: 0,
  };
  /** Gentle idle camera sway amplitude (world units); the finale turns it up a little. */
  sway = 0;
  private swayTime = 0;
  private shakeAmount = 0;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.dpr = Math.max(MIN_DPR, dprCeiling());
    this.renderer.setPixelRatio(this.dpr);
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);
    this.scene.add(this.particles.points);
    syncLightUniforms();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  get stats(): FrameStats {
    return this.statsValue;
  }

  onFrame(fn: (dt: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  start(): void {
    this.last = performance.now();
    this.renderer.setAnimationLoop((now: number) => this.frame(now));
  }

  stop(): void {
    this.renderer.setAnimationLoop(null);
  }

  /**
   * Screens without 3D (the home map) park the view: one last frame, then no render loop, so an
   * old phone's GPU is not clearing and compositing a full-screen canvas 60 times a second under
   * the menu. Waking restarts the loop.
   */
  setIdle(idle: boolean): void {
    if (idle === this.idle) return;
    this.idle = idle;
    if (idle) {
      this.renderer.render(this.scene, this.camera);
      this.stop();
    } else this.start();
  }

  private idle = false;

  setMargins(margins: Margins): void {
    this.margins = margins;
    this.refit();
  }

  /** World points the camera keeps in view; call when the room or bench layout changes. */
  setFramePoints(points: readonly THREE.Vector3[]): void {
    this.framePoints = [...points];
    this.refit();
  }

  /** A camera ray through a client (CSS pixel) position. */
  ray(clientX: number, clientY: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const ray = new THREE.Ray();
    ray.origin.setFromMatrixPosition(this.camera.matrixWorld);
    ray.direction.set(x, y, 0.5).unproject(this.camera).sub(ray.origin).normalize();
    return ray;
  }

  /** Where a ray meets the horizontal plane at height y. */
  static intersectY(ray: THREE.Ray, y: number): THREE.Vector3 | null {
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const t = (y - ray.origin.y) / ray.direction.y;
    if (t < 0) return null;
    return ray.origin.clone().addScaledVector(ray.direction, t);
  }

  /** World point to client CSS pixels, for DOM labels that follow 3D things. */
  toClient(world: THREE.Vector3): { x: number; y: number } {
    const v = world.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  /** Client-pixel box around the points the camera frames (room and bench), for layout checks. */
  frameRect(): { left: number; top: number; right: number; bottom: number } | null {
    if (this.framePoints.length === 0) return null;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const p of this.framePoints) {
      const c = this.toClient(p);
      left = Math.min(left, c.x);
      right = Math.max(right, c.x);
      top = Math.min(top, c.y);
      bottom = Math.max(bottom, c.y);
    }
    return { left, top, right, bottom };
  }

  shake(amount: number): void {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  /** Renders one frame now and returns it as a PNG data URL (used for before/after shots). */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  dispose(): void {
    this.stop();
    this.resizeObserver.disconnect();
    this.particles.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.size = { width, height };
    this.renderer.setSize(width, height, true);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.particles.setViewportHeight(height * this.dpr, FOV);
    this.refit();
  }

  private refit(): void {
    if (this.framePoints.length === 0) return;
    this.pose = fitCamera(this.camera, this.framePoints, this.size, this.margins, CAMERA_PITCH_DEG);
  }

  private frame(now: number): void {
    const dt = Math.min((now - this.last) / 1000, MAX_FRAME_DT);
    const rawMs = now - this.last;
    this.last = now;
    const t0 = performance.now();
    timeUniform.value += dt;
    this.animator.update(dt);
    for (const fn of this.listeners) fn(dt);
    this.particles.update(dt);
    this.applyCameraMotion(dt);
    this.renderer.render(this.scene, this.camera);
    const work = performance.now() - t0;
    const info = this.renderer.info.render;
    const a = 0.08;
    this.statsValue = {
      frameMs: this.statsValue.frameMs + (rawMs - this.statsValue.frameMs) * a,
      workMs: this.statsValue.workMs + (work - this.statsValue.workMs) * a,
      drawCalls: info.calls,
      triangles: info.triangles,
      pixelRatio: this.dpr,
      particles: this.particles.activeCount,
    };
    this.govern(dt);
  }

  private applyCameraMotion(dt: number): void {
    this.swayTime += dt;
    const pitch = (CAMERA_PITCH_DEG * Math.PI) / 180;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const target = this.pose.target.clone();
    if (this.sway > 0) {
      target.x += Math.sin(this.swayTime * 0.7) * this.sway;
      target.z += Math.sin(this.swayTime * 0.45) * this.sway * 0.5;
    }
    if (this.shakeAmount > 1e-4) {
      target.x += (Math.random() - 0.5) * this.shakeAmount;
      target.y += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount *= Math.exp(-dt * 14);
    }
    place(this.camera, target, dir, this.pose.distance);
  }

  /**
   * Resolution governor: if frames stay slow for a couple of seconds, render fewer pixels; if they
   * are comfortably fast, climb back. Keeps 60 fps on weaker phones at the cost of a little sharpness.
   */
  private govern(dt: number): void {
    this.governorTime += dt;
    if (this.statsValue.frameMs > SLOW_FRAME_MS) this.governorSlow += dt;
    if (this.governorTime < GOVERNOR_WINDOW_S) return;
    const slowShare = this.governorSlow / this.governorTime;
    this.governorTime = 0;
    this.governorSlow = 0;
    const maxDpr = Math.max(MIN_DPR, dprCeiling());
    let next = this.dpr;
    if (slowShare > 0.6) next = Math.max(MIN_DPR, this.dpr - 0.25);
    else if (slowShare === 0 && this.statsValue.workMs < LIGHT_WORK_MS)
      next = Math.min(maxDpr, this.dpr + 0.25);
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(this.size.width, this.size.height, true);
      this.particles.setViewportHeight(this.size.height * next, FOV);
    }
  }
}
