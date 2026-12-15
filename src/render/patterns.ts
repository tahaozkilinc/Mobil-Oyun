import * as THREE from 'three';
import type { PatternId } from '../meta/patterns';
import { palette } from '../ui/tokens';

/** Texture pixels per tile edge. Small enough for low-end GPUs, sharp enough on a phone. */
const TEXTURE_SIZE = 256;

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

function fill(ctx: CanvasRenderingContext2D, color: string, s: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s, s);
}

function petal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  width: number,
  angle: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(width, -len * 0.5, 0, -len);
  ctx.quadraticCurveTo(-width, -len * 0.5, 0, 0);
  ctx.fill();
  ctx.restore();
}

function star(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rotation = 0,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

const DRAW: Readonly<Record<PatternId, Draw>> = {
  plain: (ctx, s) => {
    fill(ctx, '#f6f0e4', s);
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(190,176,150,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    // Glaze pooled along a soft inner frame, like a hand-made tile.
    ctx.strokeStyle = 'rgba(200,186,160,0.45)';
    ctx.lineWidth = s * 0.018;
    ctx.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
  },
  cobalt: (ctx, s) => {
    fill(ctx, palette.cobalt, s);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
  },
  checker: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, s / 2, s / 2);
    ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
  },
  iznikTulip: (ctx, s) => {
    fill(ctx, '#fbf7ee', s);
    ctx.fillStyle = palette.cobalt;
    for (const dx of [-0.18, 0, 0.18]) petal(ctx, s * (0.5 + dx), s * 0.86, s * 0.5, s * 0.1, dx * 2.4);
    ctx.fillStyle = palette.tulip;
    petal(ctx, s * 0.5, s * 0.42, s * 0.28, s * 0.12, 0);
    ctx.fillStyle = palette.turquoise;
    petal(ctx, s * 0.5, s * 0.86, s * 0.2, s * 0.14, -1.2);
    petal(ctx, s * 0.5, s * 0.86, s * 0.2, s * 0.14, 1.2);
    ctx.strokeStyle = palette.cobaltDeep;
    ctx.lineWidth = s * 0.03;
    ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96);
  },
  iznikStar: (ctx, s) => {
    fill(ctx, '#fbf7ee', s);
    ctx.fillStyle = palette.turquoise;
    star(ctx, s / 2, s / 2, s * 0.42, s * 0.2, 8, Math.PI / 8);
    ctx.fillStyle = palette.cobalt;
    star(ctx, s / 2, s / 2, s * 0.24, s * 0.12, 8);
    ctx.fillStyle = palette.tulip;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.cobalt;
    for (const [x, y] of [
      [0, 0],
      [s, 0],
      [0, s],
      [s, s],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  seljukStar: (ctx, s) => {
    fill(ctx, palette.turquoiseDeep, s);
    ctx.fillStyle = palette.turquoiseLight;
    star(ctx, s / 2, s / 2, s * 0.46, s * 0.3, 8);
    ctx.fillStyle = palette.cobaltDeep;
    star(ctx, s / 2, s / 2, s * 0.3, s * 0.2, 8, Math.PI / 8);
    ctx.fillStyle = palette.goldLight;
    ctx.fillRect(s * 0.46, s * 0.3, s * 0.08, s * 0.4);
    ctx.fillRect(s * 0.3, s * 0.46, s * 0.4, s * 0.08);
  },
  kilim: (ctx, s) => {
    fill(ctx, '#f6e7cf', s);
    const band = (y: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let i = 0; i <= 4; i++) {
        ctx.lineTo((i + 0.5) * (s / 4), y - s * 0.14);
        ctx.lineTo((i + 1) * (s / 4), y);
      }
      ctx.lineTo(s, y + s * 0.1);
      ctx.lineTo(0, y + s * 0.1);
      ctx.fill();
    };
    band(s * 0.3, palette.tulip);
    band(s * 0.62, palette.orange);
    band(s * 0.94, palette.tulipDeep);
    ctx.fillStyle = palette.ink;
    for (let i = 0; i < 4; i++) star(ctx, (i + 0.5) * (s / 4), s * 0.12, s * 0.06, s * 0.025, 4);
  },
  triangles: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.fillStyle = palette.emerald;
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.lineTo(s / 2, s / 2);
    ctx.lineTo(s, s);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s / 2, s / 2);
    ctx.lineTo(0, s);
    ctx.fill();
  },
  artDeco: (ctx, s) => {
    fill(ctx, palette.emeraldDeep, s);
    ctx.strokeStyle = palette.goldLight;
    ctx.lineWidth = s * 0.03;
    for (let r = s * 0.15; r <= s * 0.95; r += s * 0.16) {
      ctx.beginPath();
      ctx.arc(s / 2, s, r, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.arc(s / 2, s, s * 0.1, Math.PI, 0);
    ctx.fill();
  },
  scandi: (ctx, s) => {
    fill(ctx, '#f4f4f1', s);
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.18, s * 0.18, s * 0.64, s * 0.64);
    ctx.fillStyle = '#9aa3ad';
    for (const [x, y] of [
      [0.18, 0.18],
      [0.82, 0.18],
      [0.18, 0.82],
      [0.82, 0.82],
    ]) {
      ctx.beginPath();
      ctx.arc(x * s, y * s, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  terrazzo: (ctx, s) => {
    fill(ctx, '#f1ece4', s);
    const colors = [palette.tulipLight, palette.turquoise, palette.goldLight, '#8a8f99', palette.orangeLight];
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const x = rnd() * s;
      const y = rnd() * s;
      const r = s * (0.012 + rnd() * 0.03);
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.6 + rnd() * 0.4), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  hexagon: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.strokeStyle = palette.cobaltLight;
    ctx.lineWidth = s * 0.025;
    const r = s / 4;
    const h = Math.sqrt(3) * r;
    for (let row = -1; row < 4; row++) {
      for (let col = -1; col < 4; col++) {
        const cx = col * r * 1.5;
        const cy = row * h + (col % 2 === 0 ? 0 : h / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const x = cx + Math.cos(a) * r * 0.92;
          const y = cy + Math.sin(a) * r * 0.92;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  },
};

const cache = new Map<PatternId, THREE.CanvasTexture>();

function makeCanvas(size: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** Texture for one tile unit; UVs in tile units make cut pieces keep the part of the motif they came from. */
export function patternTexture(id: PatternId): THREE.CanvasTexture | null {
  const cached = cache.get(id);
  if (cached) return cached;
  const canvas = makeCanvas(TEXTURE_SIZE);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return null;
  DRAW[id](ctx, TEXTURE_SIZE);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  cache.set(id, texture);
  return texture;
}

/** Small preview for the collection screen (data URL), drawn with the same code as the texture. */
export function patternPreview(id: PatternId, size = 96): string {
  const canvas = makeCanvas(size);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return '';
  DRAW[id](ctx, size);
  return canvas.toDataURL('image/png');
}
