import type { Bounds } from '../geometry/bounds';
import { boundsCorners } from '../geometry/bounds';
import type { Circle } from '../geometry/circle';
import type { ArcMagnet } from '../geometry/gestures/arc';
import type { Shape } from '../geometry/shape';
import { rotateShapeQuarter, shapeBounds } from '../geometry/shape';
import type { QuarterTurns, Vec2 } from '../geometry/vec';
import { inverseQuarter, rotateQuarter, sub } from '../geometry/vec';

export interface MagnetSlot {
  readonly bounds: Bounds;
  readonly rotations: readonly QuarterTurns[];
  readonly circles: readonly Circle[];
}

/** Maps a room point into the frame of a piece placed with the given turn and offset. */
export const roomToPiece = (p: Vec2, turns: QuarterTurns, offset: Vec2): Vec2 =>
  rotateQuarter(sub(p, offset), inverseQuarter(turns));

/**
 * Arc centres that would make this piece match an open slot when the piece's bounding-box corner
 * lands on the slot's corner. Lets a rough finger arc lock onto the curve the room actually needs.
 */
export function arcMagnetFor(piece: Shape, slots: readonly MagnetSlot[]): ArcMagnet {
  const circles: Circle[] = [];
  const radii = new Set<number>();
  for (const slot of slots) {
    if (slot.circles.length === 0) continue;
    const slotCorners = boundsCorners(slot.bounds);
    for (const turns of slot.rotations) {
      const pieceCorners = boundsCorners(shapeBounds(rotateShapeQuarter(piece, turns)));
      for (let i = 0; i < 4; i++) {
        const offset = sub(slotCorners[i], pieceCorners[i]);
        for (const c of slot.circles) {
          circles.push({ center: roomToPiece(c.center, turns, offset), radius: c.radius });
          radii.add(c.radius);
        }
      }
    }
  }
  return { circles, radii: [...radii] };
}
