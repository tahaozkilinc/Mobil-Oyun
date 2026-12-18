import * as THREE from 'three';

/** Screen margins in CSS pixels that the 3D content must stay clear of (HUD, toolbar). */
export interface Margins {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface CameraPose {
  readonly target: THREE.Vector3;
  readonly distance: number;
}

const ITERATIONS = 14;
const ndc = new THREE.Vector3();

/**
 * Places a camera looking down at `pitchDeg` so that every point lands inside the viewport minus
 * the margins, as large as possible. Perspective makes this non-linear, so it iterates: scale the
 * distance by the overshoot, then slide the target to centre the content; a dozen steps settle to
 * well under a pixel.
 */
export function fitCamera(
  camera: THREE.PerspectiveCamera,
  points: readonly THREE.Vector3[],
  viewport: { readonly width: number; readonly height: number },
  margins: Margins,
  pitchDeg: number,
): CameraPose {
  const pitch = (pitchDeg * Math.PI) / 180;
  const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const target = new THREE.Vector3();
  for (const p of points) target.add(p);
  target.divideScalar(Math.max(points.length, 1));
  let distance = 20;
  const x0 = -1 + (2 * margins.left) / viewport.width;
  const x1 = 1 - (2 * margins.right) / viewport.width;
  const y0 = -1 + (2 * margins.bottom) / viewport.height;
  const y1 = 1 - (2 * margins.top) / viewport.height;
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  for (let i = 0; i < ITERATIONS; i++) {
    place(camera, target, dir, distance);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      ndc.copy(p).project(camera);
      minX = Math.min(minX, ndc.x);
      maxX = Math.max(maxX, ndc.x);
      minY = Math.min(minY, ndc.y);
      maxY = Math.max(maxY, ndc.y);
    }
    const s = Math.max((maxX - minX) / (x1 - x0), (maxY - minY) / (y1 - y0));
    const halfH = distance * Math.tan((camera.fov * Math.PI) / 360);
    const halfW = halfH * camera.aspect;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const ex = (minX + maxX) / 2 - (x0 + x1) / 2;
    const ey = (minY + maxY) / 2 - (y0 + y1) / 2;
    target.addScaledVector(right, ex * halfW).addScaledVector(up, ey * halfH);
    distance *= s;
  }
  place(camera, target, dir, distance);
  return { target: target.clone(), distance };
}

export function place(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  dir: THREE.Vector3,
  distance: number,
): void {
  camera.position.copy(target).addScaledVector(dir, distance);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
}
