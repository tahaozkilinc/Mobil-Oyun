import type { CutPath } from '../cut';
import type { Vec2 } from '../vec';

export type GestureKind = 'straight' | 'notch' | 'arc' | 'loop';

/** A cleaned-up cut ready for the cut engine, plus what the preview needs to draw. */
export interface InterpretedCut {
  readonly kind: GestureKind;
  readonly path: CutPath;
  /** Visible part of the cut on the piece, for the dashed preview line. */
  readonly preview: readonly Vec2[];
  readonly lengthUnits: number;
  readonly angleDeg: number;
  readonly snapped: boolean;
}

/** Below this drag length (tile units) a gesture is treated as a tap. */
export const MIN_GESTURE_LENGTH = 0.12;
