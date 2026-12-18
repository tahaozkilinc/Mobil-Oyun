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

/** Deterministic pseudo-random numbers so a texture looks the same on every device. */
function seeded(start: number): () => number {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Runs a draw call once per tile corner so motifs meet seamlessly across neighbouring tiles. */
function corners(s: number, draw: (x: number, y: number, angle: number) => void): void {
  draw(0, 0, 0);
  draw(s, 0, Math.PI / 2);
  draw(s, s, Math.PI);
  draw(0, s, (Math.PI * 3) / 2);
}

function lemon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = palette.gold;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r * 0.98, 0, r * 0.16, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.28, r * 0.32, r * 0.14, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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
  marble: (ctx, s) => {
    fill(ctx, '#f7f5f2', s);
    const rnd = seeded(11);
    const vein = (width: number, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      let x = -s * 0.1;
      let y = rnd() * s;
      ctx.moveTo(x, y);
      while (x < s * 1.1) {
        x += s * (0.08 + rnd() * 0.1);
        y += s * (rnd() - 0.45) * 0.22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    for (let i = 0; i < 3; i++) vein(s * 0.012, 'rgba(150,150,160,0.55)');
    for (let i = 0; i < 4; i++) vein(s * 0.005, 'rgba(120,124,140,0.45)');
    vein(s * 0.008, 'rgba(201,160,92,0.55)');
  },
  mosaic: (ctx, s) => {
    fill(ctx, '#e9f3f2', s);
    const colors = [
      palette.turquoise,
      palette.turquoiseLight,
      palette.cobaltLight,
      palette.cobalt,
      '#bfeee8',
    ];
    const rnd = seeded(5);
    const n = 6;
    const cell = s / n;
    const gap = s * 0.012;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.fillRect(i * cell + gap, j * cell + gap, cell - gap * 2, cell - gap * 2);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 0, s, s * 0.45);
  },
  kutahya: (ctx, s) => {
    fill(ctx, '#fbf5e8', s);
    // Carnation: a fan of red petals on a green stem, with blue leaves.
    ctx.fillStyle = palette.emerald;
    ctx.fillRect(s * 0.485, s * 0.45, s * 0.03, s * 0.45);
    ctx.fillStyle = palette.cobalt;
    petal(ctx, s * 0.5, s * 0.78, s * 0.3, s * 0.08, -1.0);
    petal(ctx, s * 0.5, s * 0.78, s * 0.3, s * 0.08, 1.0);
    ctx.fillStyle = palette.tulip;
    for (let k = -2; k <= 2; k++) petal(ctx, s * 0.5, s * 0.46, s * 0.3, s * 0.07, k * 0.38);
    ctx.fillStyle = palette.goldLight;
    disc(ctx, s * 0.5, s * 0.46, s * 0.045);
    ctx.fillStyle = palette.turquoise;
    corners(s, (x, y) => disc(ctx, x, y, s * 0.1));
    ctx.strokeStyle = palette.cobaltDeep;
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96);
  },
  zellige: (ctx, s) => {
    fill(ctx, '#f4efe2', s);
    ctx.fillStyle = palette.emerald;
    star(ctx, s / 2, s / 2, s * 0.44, s * 0.3, 8, Math.PI / 8);
    ctx.fillStyle = '#f4efe2';
    star(ctx, s / 2, s / 2, s * 0.32, s * 0.22, 8, Math.PI / 8);
    ctx.fillStyle = palette.cobalt;
    star(ctx, s / 2, s / 2, s * 0.2, s * 0.09, 4, Math.PI / 4);
    ctx.fillStyle = palette.goldDeep;
    corners(s, (x, y) => star(ctx, x, y, s * 0.16, s * 0.07, 4));
  },
  cementRose: (ctx, s) => {
    fill(ctx, '#efe6d6', s);
    ctx.fillStyle = palette.inkSoft;
    corners(s, (x, y) => disc(ctx, x, y, s * 0.22));
    ctx.fillStyle = '#efe6d6';
    corners(s, (x, y) => disc(ctx, x, y, s * 0.14));
    ctx.fillStyle = palette.tulipDeep;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.ellipse(
        s / 2 + Math.cos(a) * s * 0.14,
        s / 2 + Math.sin(a) * s * 0.14,
        s * 0.13,
        s * 0.08,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = palette.goldLight;
    disc(ctx, s / 2, s / 2, s * 0.06);
  },
  azulejo: (ctx, s) => {
    fill(ctx, '#f8fbff', s);
    ctx.strokeStyle = palette.cobalt;
    ctx.fillStyle = palette.cobalt;
    ctx.lineWidth = s * 0.025;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) petal(ctx, s / 2, s / 2, s * 0.2, s * 0.05, (k * Math.PI) / 4);
    corners(s, (x, y, a) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.2, 0, Math.PI / 2);
      ctx.stroke();
      petal(ctx, 0, 0, s * 0.14, s * 0.04, (Math.PI * 3) / 4);
      ctx.restore();
    });
    ctx.fillStyle = palette.cobaltLight;
    disc(ctx, s / 2, s / 2, s * 0.05);
  },
  wave: (ctx, s) => {
    fill(ctx, '#eaf6fb', s);
    const band = (y: number, color: string, amp: number): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += s / 32) ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 4) * amp);
      ctx.lineTo(s, s);
      ctx.lineTo(0, s);
      ctx.fill();
    };
    band(s * 0.3, palette.turquoiseLight, s * 0.05);
    band(s * 0.55, palette.turquoise, s * 0.05);
    band(s * 0.8, palette.cobalt, s * 0.05);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let x = s / 16; x < s; x += s / 4) disc(ctx, x, s * 0.25, s * 0.02);
  },
  lemon: (ctx, s) => {
    fill(ctx, '#f9fbf3', s);
    ctx.fillStyle = palette.emerald;
    petal(ctx, s * 0.5, s * 0.2, s * 0.22, s * 0.07, -2.2);
    petal(ctx, s * 0.5, s * 0.2, s * 0.22, s * 0.07, 2.2);
    ctx.fillStyle = palette.emeraldDeep;
    ctx.fillRect(s * 0.49, s * 0.12, s * 0.02, s * 0.12);
    lemon(ctx, s * 0.36, s * 0.55, s * 0.16, -0.5);
    lemon(ctx, s * 0.64, s * 0.62, s * 0.16, 0.4);
    ctx.strokeStyle = palette.cobaltLight;
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
  },
  herringbone: (ctx, s) => {
    fill(ctx, palette.woodDeep, s);
    const woods = [palette.wood, '#d79a63', '#b97a45', '#e0aa72'];
    // Staircases of one long and one standing plank, repeated every half tile: seamless both ways.
    const w = s / 8;
    ctx.lineWidth = s * 0.008;
    ctx.strokeStyle = 'rgba(70,40,20,0.6)';
    let k = 0;
    const plank = (x: number, y: number, pw: number, ph: number): void => {
      ctx.fillStyle = woods[k++ % woods.length];
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeRect(x, y, pw, ph);
    };
    for (let c = -3; c <= 2; c++) {
      for (let n = -2; n <= 9; n++) {
        const x = n * w + (c * s) / 2;
        const y = n * w;
        plank(x, y, w * 2, w);
        plank(x, y + w, w, w * 2);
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
