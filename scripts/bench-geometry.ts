import { subtract } from '../src/geometry/boolean';
import { circleRing } from '../src/geometry/circle';
import { cutShape } from '../src/geometry/cut';
import { findBestPlacement, makeFitTarget } from '../src/geometry/fit';
import { makeShape, rectShape } from '../src/geometry/shape';
import { ALL_QUARTER_TURNS, vec } from '../src/geometry/vec';

const RUNS = 50;

function time(label: string, fn: () => void): void {
  const start = performance.now();
  for (let i = 0; i < RUNS; i++) fn();
  console.info(`${label}: ${((performance.now() - start) / RUNS).toFixed(3)} ms`);
}

const rectTargets = Array.from({ length: 12 }, (_, i) =>
  makeFitTarget(`r${i}`, rectShape(i * 1.1, 0, 1, 0.25 + (i % 6) * 0.125), ALL_QUARTER_TURNS),
);
const arcTargets = Array.from({ length: 6 }, (_, i) => {
  const cell = rectShape(i, 0, 1, 1);
  const pool = makeShape(circleRing({ center: vec(i + 1.4, 1.6), radius: 1 }));
  return makeFitTarget(`a${i}`, subtract(cell, pool)[0], ALL_QUARTER_TURNS);
});
const half = cutShape(rectShape(0, 0, 1, 1), { kind: 'open', points: [vec(0, 0.5), vec(1, 0.5)] });
if (!half) throw new Error('benchmark setup failed');
const piece = half.pieces[0];

time('straight cut', () =>
  cutShape(rectShape(0, 0, 1, 1), { kind: 'open', points: [vec(0, 0.3), vec(1, 0.7)] }),
);
time('placement search over 18 slots', () => findBestPlacement(piece, [...rectTargets, ...arcTargets]));
