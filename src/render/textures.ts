import * as THREE from 'three';

/**
 * Small procedural canvas textures. All of them are at most 256 px so memory stays tiny on phones;
 * each is built once and cached.
 */

const cache = new Map<string, THREE.CanvasTexture>();

function canvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}

/** Soft round shadow for "blob" shadows under pieces (no shadow maps needed). */
export function blobShadowTexture(): THREE.CanvasTexture {
  return canvasTexture(
    'blob',
    128,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(20,18,40,0.55)');
      g.addColorStop(0.55, 'rgba(20,18,40,0.28)');
      g.addColorStop(1, 'rgba(20,18,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    false,
  );
}

/** Round sprite with a bright core; particles tint it. */
export function sparkTexture(): THREE.CanvasTexture {
  return canvasTexture(
    'spark',
    64,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    false,
  );
}

/**
 * Green self-healing cutting mat: a line every quarter tile, a bold line every tile, and ruler
 * ticks every eighth along the border. One texture repeat = one tile.
 */
export function cuttingMatTexture(mat: string, line: string): THREE.CanvasTexture {
  const texture = canvasTexture(`mat:${mat}:${line}`, 256, (ctx, s) => {
    ctx.fillStyle = mat;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = line;
    for (let i = 0; i < 8; i++) {
      const p = (i * s) / 8;
      const major = i === 0;
      const quarter = i % 2 === 0;
      ctx.globalAlpha = major ? 0.75 : quarter ? 0.38 : 0.16;
      ctx.lineWidth = major ? 4 : quarter ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Wall finish: small wall tiles with light grout, tinted by the material colour. */
export function wallTileTexture(): THREE.CanvasTexture {
  const texture = canvasTexture('wall', 128, (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
    const n = 4;
    const step = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const g = ctx.createLinearGradient(x * step, y * step, (x + 1) * step, (y + 1) * step);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, '#e9e4dc');
        ctx.fillStyle = g;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Wood grain for the workbench. */
export function woodTexture(light: string, dark: string): THREE.CanvasTexture {
  const texture = canvasTexture(`wood:${light}:${dark}`, 256, (ctx, s) => {
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = dark;
    for (let i = 0; i < 18; i++) {
      const y = (i / 18) * s + Math.sin(i * 12.9898) * 4;
      ctx.globalAlpha = 0.12 + ((i * 7) % 5) * 0.03;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Releases every cached texture (used by tests and on a hard theme swap). */
export function disposeTextures(): void {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
