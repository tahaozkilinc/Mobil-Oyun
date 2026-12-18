import * as THREE from 'three';
import type { Vec2 } from '../geometry/vec';
import { distance, lerp } from '../geometry/vec';
import { CutLine } from './cutLine';
import { theme } from './theme';

/** World size of the numbered badges and of the tracing finger. */
const BADGE_WORLD = 0.34;
const FINGER_WORLD = 0.42;
/** Seconds the finger takes to trace the next cut, then rests before tracing it again. */
const TRACE_S = 1.15;
const REST_S = 0.45;
const MAX_LINES = 8;
const LIFT = 0.03;

const textures = new Map<string, THREE.CanvasTexture>();

function canvasTexture(key: string, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.Texture {
  const cached = textures.get(key);
  if (cached) return cached;
  const size = 128;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return new THREE.Texture();
  canvas.width = size;
  canvas.height = size;
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

/** Round gold badge with the cut's number, so a multi-cut shape reads as a recipe: 1, 2, 3... */
function badgeTexture(n: number, current: boolean): THREE.Texture {
  return canvasTexture(`badge:${n}:${current ? 1 : 0}`, (ctx, s) => {
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = '#20263a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.37, 0, Math.PI * 2);
    ctx.fillStyle = current ? '#f5b82e' : '#fff6e5';
    ctx.fill();
    ctx.fillStyle = '#20263a';
    ctx.font = `800 ${Math.round(s * 0.5)}px 'Baloo 2', 'Trebuchet MS', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), s / 2, s * 0.54);
  });
}

/** Soft glowing fingertip that traces the next cut. */
function fingerTexture(): THREE.Texture {
  return canvasTexture('finger', (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,246,201,0.95)');
    g.addColorStop(0.5, 'rgba(245,184,46,0.55)');
    g.addColorStop(1, 'rgba(245,184,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.2, 0, Math.PI * 2);
    ctx.lineWidth = s * 0.05;
    ctx.strokeStyle = '#20263a';
    ctx.stroke();
  });
}

function spriteOf(texture: THREE.Texture): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, transparent: true }),
  );
  sprite.renderOrder = 32;
  sprite.visible = false;
  return sprite;
}

function polylineLength(points: readonly Vec2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
  return total;
}

function pointAlong(points: readonly Vec2[], f: number): Vec2 {
  const target = polylineLength(points) * f;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const d = distance(points[i - 1], points[i]);
    if (walked + d >= target && d > 0) return lerp(points[i - 1], points[i], (target - walked) / d);
    walked += d;
  }
  return points[points.length - 1];
}

/**
 * The master's hint drawn on the piece: every cut still needed, numbered in order, the next one
 * bright and traced by a moving fingertip, the later ones fainter. Lives in the piece's own frame.
 */
export class HintGuide {
  private readonly lines: CutLine[] = [];
  private readonly badges: THREE.Sprite[] = [];
  private readonly finger = spriteOf(fingerTexture());
  private path: readonly Vec2[] = [];
  private height = 0;
  private clock = 0;
  private shown = false;

  constructor() {
    for (let i = 0; i < MAX_LINES; i++) {
      this.lines.push(new CutLine(i === 0 ? 0.12 : 0.08));
      this.badges.push(spriteOf(badgeTexture(1, false)));
    }
  }

  get visible(): boolean {
    return this.shown;
  }

  /** Draws the cuts (piece-frame polylines, in order) on the given piece mesh. */
  show(parent: THREE.Object3D, cuts: readonly (readonly Vec2[])[], height: number, scale: number): void {
    const t = theme();
    this.height = height;
    this.path = cuts[0] ?? [];
    for (let i = 0; i < MAX_LINES; i++) {
      const line = this.lines[i];
      const badge = this.badges[i];
      const cut = cuts[i];
      if (!cut || cut.length < 2) {
        line.hide();
        badge.visible = false;
        continue;
      }
      line.show(parent, cut, height, scale, i === 0 ? 'perfect' : 'guide');
      line.mesh.material.uniforms.uOpacity.value = i === 0 ? 1 : 0.8;
      line.mesh.renderOrder = i === 0 ? 22 : 21;
      if (badge.parent !== parent) parent.add(badge);
      badge.material.map = badgeTexture(i + 1, i === 0);
      badge.material.needsUpdate = true;
      // The badge sits just before the line starts, so it never hides the line itself.
      const start = cut[0];
      const next = cut[1];
      const len = distance(start, next) || 1;
      const back = (BADGE_WORLD * 0.55) / scale;
      const at = {
        x: start.x - ((next.x - start.x) / len) * back,
        y: start.y - ((next.y - start.y) / len) * back,
      };
      badge.position.set(at.x, height + LIFT, -at.y);
      badge.scale.setScalar(BADGE_WORLD / scale);
      badge.visible = true;
    }
    if (this.finger.parent !== parent) parent.add(this.finger);
    this.finger.scale.setScalar(FINGER_WORLD / scale);
    this.finger.material.color.set(t.cutLine.perfect).lerp(new THREE.Color('#ffffff'), 0.6);
    this.finger.visible = this.path.length >= 2;
    this.clock = 0;
    this.shown = true;
    this.update(0);
  }

  update(dt: number): void {
    if (!this.shown || this.path.length < 2) return;
    this.clock = (this.clock + dt) % (TRACE_S + REST_S);
    const f = Math.min(1, this.clock / TRACE_S);
    const eased = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
    const p = pointAlong(this.path, eased);
    this.finger.position.set(p.x, this.height + LIFT * 1.5, -p.y);
    const fade = this.clock > TRACE_S ? 1 - (this.clock - TRACE_S) / REST_S : Math.min(1, this.clock / 0.15);
    this.finger.material.opacity = Math.max(0, fade);
  }

  hide(): void {
    this.shown = false;
    for (const line of this.lines) line.hide();
    for (const badge of this.badges) badge.visible = false;
    this.finger.visible = false;
  }

  dispose(): void {
    for (const line of this.lines) line.dispose();
    for (const s of [...this.badges, this.finger]) {
      s.material.dispose();
      s.removeFromParent();
    }
  }
}
