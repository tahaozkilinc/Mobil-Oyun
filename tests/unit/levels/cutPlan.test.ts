import { describe, expect, it } from 'vitest';
import { subtract } from '../../../src/geometry/boolean';
import { circleRing } from '../../../src/geometry/circle';
import { makeShape, rectShape } from '../../../src/geometry/shape';
import { vec } from '../../../src/geometry/vec';
import { planCuts, planProducesTarget, requiredTool } from '../../../src/levels/cutPlan';
import { poly, unitSquare } from '../geometry/helpers';

describe('planCuts', () => {
  it('needs nothing for a whole tile', () => {
    expect(planCuts(unitSquare(), unitSquare(), [])).toEqual([]);
  });

  it('plans one straight cut for an edge strip', () => {
    const items = planCuts(unitSquare(), rectShape(0, 0, 1, 0.375), [])!;
    expect(items.map((i) => i.kind)).toEqual(['straight']);
    expect(requiredTool(items)).toBe('glassCutter');
  });

  it('plans separate straight cuts for a convex corner piece', () => {
    const items = planCuts(unitSquare(), poly([0, 0], [0.75, 0], [0.75, 0.25], [0.5, 0.5], [0, 0.5]), [])!;
    expect(items.every((i) => i.kind === 'straight')).toBe(true);
    expect(items).toHaveLength(3);
  });

  it('plans a notch for an L shape around a column', () => {
    const target = subtract(unitSquare(), rectShape(0.5, 0.5, 0.5, 0.5))[0];
    const items = planCuts(unitSquare(), target, [])!;
    expect(items.map((i) => i.kind)).toEqual(['notch']);
    expect(requiredTool(items)).toBe('wetSaw');
    expect(planProducesTarget(unitSquare(), target, items)).toBe(true);
  });

  it('plans an arc for a tile at a pool edge', () => {
    const circle = { center: vec(1.375, 1.25), radius: 1 };
    const target = subtract(unitSquare(), makeShape(circleRing(circle)))[0];
    const items = planCuts(unitSquare(), target, [circle])!;
    expect(items.map((i) => i.kind)).toContain('arc');
    expect(requiredTool(items)).toBe('grinder');
    expect(planProducesTarget(unitSquare(), target, items)).toBe(true);
  });

  it('plans a loop for a pipe hole', () => {
    const pipe = { center: vec(0.5, 0.4375), radius: 0.25 };
    const target = makeShape(unitSquare().outer, [circleRing(pipe)]);
    const items = planCuts(unitSquare(), target, [pipe])!;
    expect(items.map((i) => i.kind)).toEqual(['loop']);
    expect(requiredTool(items)).toBe('laser');
    expect(planProducesTarget(unitSquare(), target, items)).toBe(true);
  });

  it('returns null when the target floats inside the piece without touching its edge', () => {
    expect(planCuts(rectShape(0, 0, 2, 2), rectShape(0.5, 0.5, 1, 1), [])).toBeNull();
  });
});
