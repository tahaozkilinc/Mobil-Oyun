import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Ring } from '../geometry/ring';
import { ringPerimeter } from '../geometry/ring';
import type { Shape } from '../geometry/shape';
import { shapeArea } from '../geometry/shape';
import type { Vec2 } from '../geometry/vec';

/**
 * Geometry builders. Every builder works in "plane units" (1 = one tile edge) and lays the 2D
 * game plane onto the 3D ground: 2D (x, y) becomes 3D (x, height, -y), so a counter-clockwise
 * rotation in 2D equals a positive rotation about +Y in 3D.
 */

/** Material slots of extruded meshes: caps carry the tile face, sides the tile body. */
export const CAP_GROUP = 0;
export const SIDE_GROUP = 1;

const toV2 = (p: Vec2): THREE.Vector2 => new THREE.Vector2(p.x, p.y);

export function toThreeShape(shape: Shape): THREE.Shape {
  const s = new THREE.Shape(shape.outer.map(toV2));
  for (const hole of shape.holes) s.holes.push(new THREE.Path(hole.map(toV2)));
  return s;
}

/** Lays an XY geometry flat (normal up) and keeps (x, y) -> (x, -z). */
function layFlat(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * The widest bevel a shape can take without its inset outline folding over: thin slivers get a
 * finer bevel. Area / perimeter is half the width of a long strip.
 */
export function safeBevel(shape: Shape, wanted: number): number {
  const perimeter = ringPerimeter(shape.outer) + shape.holes.reduce((s, h) => s + ringPerimeter(h), 0);
  if (perimeter <= 0) return 0;
  const halfWidth = shapeArea(shape) / perimeter;
  return Math.max(0.002, Math.min(wanted, halfWidth * 0.45));
}

export interface ExtrudeOptions {
  readonly height: number;
  readonly bevel?: number;
  readonly bevelSegments?: number;
  /** Base height of the solid. */
  readonly base?: number;
  /** Cap UVs are plane coordinates minus this origin (1 UV unit = 1 tile). */
  readonly uvOrigin?: Vec2;
}

/**
 * A solid with straight sides and a rounded bevel whose footprint is exactly the shape: the bevel
 * is inset (bevelOffset = -bevel) so tiles never overlap their neighbours.
 */
export function extrudeShape(shape: Shape, options: ExtrudeOptions): THREE.BufferGeometry {
  const bevel = Math.min(options.bevel ?? 0, options.height / 3);
  const depth = Math.max(1e-4, options.height - 2 * bevel);
  const geometry = new THREE.ExtrudeGeometry(toThreeShape(shape), {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: options.bevelSegments ?? 2,
    curveSegments: 1,
  });
  layFlat(geometry);
  geometry.translate(0, (options.base ?? 0) + bevel, 0);
  remapCapUVs(geometry, options.uvOrigin ?? { x: 0, y: 0 });
  geometry.computeBoundingSphere();
  return geometry;
}

/** Recomputes UVs from plane coordinates, e.g. to align a placed tile's pattern with its slot. */
export function remapUVs(geometry: THREE.BufferGeometry, map: (p: Vec2) => Vec2): void {
  const pos = geometry.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const q = map({ x: pos.getX(i), y: -pos.getZ(i) });
    uv[i * 2] = q.x;
    uv[i * 2 + 1] = q.y;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** UVs measured from an origin: 1 UV unit = 1 tile, so patterns line up with the tile grid. */
export const remapCapUVs = (geometry: THREE.BufferGeometry, origin: Vec2): void =>
  remapUVs(geometry, (p) => ({ x: p.x - origin.x, y: p.y - origin.y }));

/** A flat polygon at a fixed height. */
export function flatShape(shape: Shape, height = 0, uvOrigin: Vec2 = { x: 0, y: 0 }): THREE.BufferGeometry {
  const geometry = layFlat(new THREE.ShapeGeometry(toThreeShape(shape), 1));
  geometry.translate(0, height, 0);
  remapCapUVs(geometry, uvOrigin);
  return geometry;
}

/**
 * Smooth-normal copy for inverted-hull outlines. Extruded meshes have split normals at every hard
 * edge; pushing those apart would tear the hull, so vertices are welded first.
 */
export function outlineGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry();
  plain.setAttribute('position', source.getAttribute('position').clone());
  const welded = mergeVertices(plain, 1e-4);
  welded.computeVertexNormals();
  plain.dispose();
  return welded;
}

/**
 * Merges non-indexed geometries that use the CAP/SIDE groups into one geometry with exactly one
 * group per material index, so a whole floor of tiles costs one draw call per material.
 */
export function mergeByGroups(
  geometries: readonly THREE.BufferGeometry[],
  materialCount = 2,
): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv'] as const;
  const buckets: number[][][] = Array.from({ length: materialCount }, () => names.map(() => []));
  for (const g of geometries) {
    const source = g.index ? g.toNonIndexed() : g;
    const groups =
      source.groups.length > 0
        ? source.groups
        : [{ start: 0, count: source.getAttribute('position').count, materialIndex: 0 }];
    for (const group of groups) {
      const bucket = buckets[Math.min(group.materialIndex ?? 0, materialCount - 1)];
      names.forEach((name, a) => {
        const attr = source.getAttribute(name);
        for (let i = group.start; i < group.start + group.count; i++) {
          for (let c = 0; c < attr.itemSize; c++) bucket[a].push(attr.getComponent(i, c));
        }
      });
    }
    if (source !== g) source.dispose();
  }
  const merged = new THREE.BufferGeometry();
  const sizes = [3, 3, 2];
  names.forEach((name, a) => {
    const all = buckets.flatMap((b) => b[a]);
    merged.setAttribute(name, new THREE.Float32BufferAttribute(all, sizes[a]));
  });
  let start = 0;
  buckets.forEach((b, materialIndex) => {
    const count = b[0].length / 3;
    if (count > 0) merged.addGroup(start, count, materialIndex);
    start += count;
  });
  merged.computeBoundingSphere();
  return merged;
}

/** Unit direction of the miter at vertex i of a closed ring, scaled so edges move by 1. */
function miter(ring: Ring, i: number, maxScale = 3): Vec2 {
  const n = ring.length;
  const prev = ring[(i - 1 + n) % n];
  const cur = ring[i];
  const next = ring[(i + 1) % n];
  const e1 = { x: cur.x - prev.x, y: cur.y - prev.y };
  const e2 = { x: next.x - cur.x, y: next.y - cur.y };
  const l1 = Math.hypot(e1.x, e1.y) || 1;
  const l2 = Math.hypot(e2.x, e2.y) || 1;
  // Right-hand normals point outwards for a counter-clockwise ring.
  const n1 = { x: e1.y / l1, y: -e1.x / l1 };
  const n2 = { x: e2.y / l2, y: -e2.x / l2 };
  const bx = n1.x + n2.x;
  const by = n1.y + n2.y;
  const bl = Math.hypot(bx, by);
  if (bl < 1e-6) return n1;
  const dir = { x: bx / bl, y: by / bl };
  const cosHalf = dir.x * n1.x + dir.y * n1.y;
  const scale = Math.min(maxScale, 1 / Math.max(cosHalf, 1e-3));
  return { x: dir.x * scale, y: dir.y * scale };
}

/** Moves every edge of a counter-clockwise ring outward by d (inward if d < 0), with miter joints. */
export function offsetRing(ring: Ring, d: number): Vec2[] {
  return ring.map((p, i) => {
    const m = miter(ring, i);
    return { x: p.x + m.x * d, y: p.y + m.y * d };
  });
}

/**
 * A flat strip along a closed ring, `width` wide on the inner side (outer side when width < 0 on a
 * CCW ring). U runs along the ring in plane units, V is 0 at the ring and 1 at the far edge.
 */
export function ribbonGeometry(ring: Ring, width: number, height: number): THREE.BufferGeometry {
  const n = ring.length;
  const inner = offsetRing(ring, -width);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let u = 0;
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    if (i > 0) {
      const a = ring[i - 1];
      const b = ring[k];
      u += Math.hypot(b.x - a.x, b.y - a.y);
    }
    positions.push(ring[k].x, height, -ring[k].y, inner[k].x, height, -inner[k].y);
    uvs.push(u, 0, u, 1);
    if (i > 0) {
      const base = (i - 1) * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Array<number>(positions.length).fill(0).map((_, j) => (j % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A flat open polyline strip in 3D (for cut previews); U is the distance along the line. */
export function polylineStrip(points: readonly THREE.Vector3[], width: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let u = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * (width / 2);
    const nz = (dx / l) * (width / 2);
    if (i > 0) u += p.distanceTo(points[i - 1]);
    positions.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz);
    uvs.push(u, 0, u, 1);
    if (i > 0) {
      const base = (i - 1) * 2;
      // Counter-clockwise seen from above (+Y), so the strip faces the camera.
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
