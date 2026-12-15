import './ui/styles/base.css';
import * as THREE from 'three';
import { shapeBounds } from './geometry/shape';
import { campaignLevel } from './levels/catalog';
import { BenchView } from './render/benchView';
import { PieceMesh } from './render/pieceMesh';
import { RoomView } from './render/roomView';
import { floorPatternFor } from './render/roomStyle';
import { SceneView } from './render/SceneView';
import { applyTokens } from './ui/tokens';

/** Temporary scene harness for phase (c): renders a campaign level statically. */
async function boot(): Promise<void> {
  applyTokens();
  const root = document.getElementById('app');
  if (!root) return;
  const stage = document.createElement('div');
  stage.className = 'stage';
  root.appendChild(stage);
  const view = new SceneView(stage);
  const params = new URLSearchParams(location.search);
  const index = Number(params.get('level') ?? '0');
  const level = await campaignLevel(index);
  const pattern = floorPatternFor(level);

  const room = new RoomView(level, pattern);
  room.layout({ center: new THREE.Vector3(0, 0, -3.2), width: 6.8, depth: 5.8, maxScale: 1.7 });
  view.scene.add(room.group);

  const bench = new BenchView();
  bench.layout(new THREE.Vector3(0, -0.5, 0.5));
  view.scene.add(bench.group);
  const pieces = level.slabs.slice(0, 4).map((slab) => ({
    id: slab.id,
    mesh: new PieceMesh(slab.shape, { pattern, material: slab.material, thickness: slab.thickness }),
    frameBounds: shapeBounds(slab.shape),
  }));
  await bench.arrange(pieces, pieces[0]?.id ?? null, null);
  bench.setQueue(Math.max(0, level.slabs.length - 4));

  view.setFramePoints([...room.framePoints(), ...bench.framePoints()]);
  view.start();
  const w = window as unknown as Record<string, unknown>;
  w.__scene = { view, room, bench, level };
}

void boot();
