import { describe, expect, it } from 'vitest';
import { Animator, Spring, ease, hop } from '../../../src/render/anim';

describe('Animator', () => {
  it('runs a tween to its end value and resolves', async () => {
    const a = new Animator();
    let value = 0;
    const done = a.tween({ duration: 1, ease: ease.linear }, (k) => (value = k));
    a.update(0.5);
    expect(value).toBeCloseTo(0.5);
    a.update(0.6);
    expect(value).toBe(1);
    await done;
    expect(a.active).toBe(0);
  });

  it('waits for the delay before updating', () => {
    const a = new Animator();
    let calls = 0;
    void a.tween({ duration: 0.2, delay: 0.3 }, () => calls++);
    a.update(0.2);
    expect(calls).toBe(0);
    a.update(0.2);
    expect(calls).toBe(1);
  });

  it('cancels by owner and still resolves the promise', async () => {
    const a = new Animator();
    const owner = {};
    let last = -1;
    const p = a.tween({ duration: 1, owner }, (k) => (last = k));
    void a.tween({ duration: 1 }, () => undefined);
    a.cancel(owner);
    await p;
    expect(last).toBe(-1);
    expect(a.active).toBe(1);
  });

  it('scales durations by speed (reduced motion)', () => {
    const a = new Animator();
    a.speed = 0.25;
    let value = 0;
    void a.tween({ duration: 1, ease: ease.linear }, (k) => (value = k));
    a.update(0.25);
    expect(value).toBe(1);
  });

  it('handles zero-length tweens', () => {
    const a = new Animator();
    let value = 0;
    void a.tween({ duration: 0 }, (k) => (value = k));
    a.update(0.016);
    expect(value).toBe(1);
  });
});

describe('easing and springs', () => {
  it('easings start at 0 and end at 1', () => {
    for (const fn of Object.values(ease)) {
      expect(fn(0)).toBeCloseTo(0, 5);
      expect(fn(1)).toBeCloseTo(1, 5);
    }
    expect(hop(0.5)).toBe(1);
    expect(hop(0)).toBe(0);
  });

  it('a spring settles on its target even with long frames', () => {
    const s = new Spring(0);
    s.target = 1;
    for (let i = 0; i < 200; i++) s.step(0.1);
    expect(s.value).toBeCloseTo(1, 3);
    expect(s.settled).toBe(true);
  });
});
