import type { Circle } from '../geometry/circle';
import type { ArcMagnet } from '../geometry/gestures/arc';
import { interpretArc } from '../geometry/gestures/arc';
import { interpretLoop, isClosedStroke } from '../geometry/gestures/loop';
import { interpretNotch } from '../geometry/gestures/notch';
import { interpretStraight } from '../geometry/gestures/straight';
import type { GestureKind, InterpretedCut } from '../geometry/gestures/types';
import type { Shape } from '../geometry/shape';
import type { AssistSettings } from '../geometry/snap';
import type { Vec2 } from '../geometry/vec';
import type { ToolId } from '../levels/types';

export interface ToolDef {
  readonly id: ToolId;
  /** Cut kinds this tool can make; every tool can at least cut straight. */
  readonly kinds: readonly GestureKind[];
}

export const TOOLS: Readonly<Record<ToolId, ToolDef>> = {
  glassCutter: { id: 'glassCutter', kinds: ['straight'] },
  wetSaw: { id: 'wetSaw', kinds: ['straight', 'notch'] },
  grinder: { id: 'grinder', kinds: ['straight', 'arc'] },
  laser: { id: 'laser', kinds: ['straight', 'notch', 'loop'] },
};

export interface GestureContext {
  readonly assist: AssistSettings;
  readonly arcMagnet: ArcMagnet;
  readonly holeRadii: readonly number[];
}

export function interpretGesture(
  tool: ToolId,
  shape: Shape,
  samples: readonly Vec2[],
  context: GestureContext,
): InterpretedCut | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  switch (tool) {
    case 'glassCutter':
      return interpretStraight(shape, first, last, context.assist);
    case 'wetSaw':
      return interpretNotch(shape, samples, context.assist);
    case 'grinder':
      return interpretArc(shape, samples, context.assist, context.arcMagnet);
    case 'laser':
      return isClosedStroke(samples)
        ? interpretLoop(shape, samples, context.assist, context.holeRadii)
        : interpretNotch(shape, samples, context.assist);
  }
}

export const holeRadiiOf = (circles: readonly Circle[]): number[] => [
  ...new Set(circles.map((c) => c.radius)),
];
