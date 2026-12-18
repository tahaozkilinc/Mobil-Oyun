export interface PackItem {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly rotatable: boolean;
}

export interface PackedItem {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotated: boolean;
}

export interface PackedBin {
  readonly items: PackedItem[];
}

interface FreeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Bin {
  items: PackedItem[];
  free: FreeRect[];
}

const FIT_EPSILON = 1e-9;

/**
 * Guillotine bin packing (best short side fit). Every layout it returns can be separated with
 * straight edge-to-edge cuts, which is exactly what a glass cutter can do.
 */
export function packGuillotine(items: readonly PackItem[], binWidth: number, binHeight: number): PackedBin[] {
  const sorted = [...items].sort(
    (a, b) =>
      Math.max(b.width, b.height) - Math.max(a.width, a.height) || b.width * b.height - a.width * a.height,
  );
  const bins: Bin[] = [];
  for (const item of sorted) {
    let best: { bin: Bin; rect: FreeRect; rotated: boolean; score: number } | null = null;
    for (const bin of bins) {
      for (const rect of bin.free) {
        for (const rotated of item.rotatable ? [false, true] : [false]) {
          const w = rotated ? item.height : item.width;
          const h = rotated ? item.width : item.height;
          if (w > rect.width + FIT_EPSILON || h > rect.height + FIT_EPSILON) continue;
          const score = Math.min(rect.width - w, rect.height - h);
          if (!best || score < best.score) best = { bin, rect, rotated, score };
        }
      }
    }
    if (!best) {
      const fresh: Bin = { items: [], free: [{ x: 0, y: 0, width: binWidth, height: binHeight }] };
      bins.push(fresh);
      const rotated =
        item.rotatable && (item.width > binWidth + FIT_EPSILON || item.height > binHeight + FIT_EPSILON);
      best = { bin: fresh, rect: fresh.free[0], rotated, score: 0 };
    }
    const { bin, rect, rotated } = best;
    const w = rotated ? item.height : item.width;
    const h = rotated ? item.width : item.height;
    bin.items.push({ id: item.id, x: rect.x, y: rect.y, width: w, height: h, rotated });
    bin.free = bin.free.filter((r) => r !== rect);
    const leftoverW = rect.width - w;
    const leftoverH = rect.height - h;
    const splitHorizontally = leftoverW < leftoverH;
    const right: FreeRect = {
      x: rect.x + w,
      y: rect.y,
      width: leftoverW,
      height: splitHorizontally ? h : rect.height,
    };
    const top: FreeRect = {
      x: rect.x,
      y: rect.y + h,
      width: splitHorizontally ? rect.width : w,
      height: leftoverH,
    };
    for (const r of [right, top]) if (r.width > FIT_EPSILON && r.height > FIT_EPSILON) bin.free.push(r);
  }
  return bins.map((b) => ({ items: b.items }));
}

/** Free area of a bin that no packed item uses, as rectangles (for breaking off corners). */
export function unusedRects(
  bin: PackedBin,
  binWidth: number,
  binHeight: number,
): { x: number; y: number; width: number; height: number }[] {
  const maxX = Math.max(0, ...bin.items.map((i) => i.x + i.width));
  const maxY = Math.max(0, ...bin.items.map((i) => i.y + i.height));
  const rects = [];
  if (binWidth - maxX > FIT_EPSILON) rects.push({ x: maxX, y: 0, width: binWidth - maxX, height: binHeight });
  if (binHeight - maxY > FIT_EPSILON) rects.push({ x: 0, y: maxY, width: maxX, height: binHeight - maxY });
  return rects;
}
