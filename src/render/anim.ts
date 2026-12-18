/**
 * Tweens and springs driven by the frame loop. No physics: everything is easing curves and damped
 * springs, so the motion is predictable, cheap and easy to tune.
 */

export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  outElastic: (t: number) => {
    if (t === 0 || t === 1) return t;
    return 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * 2 * Math.PI) / 3) + 1;
  },
} as const satisfies Record<string, Ease>;

interface Tween {
  elapsed: number;
  readonly delay: number;
  readonly duration: number;
  readonly ease: Ease;
  readonly update: (k: number, raw: number) => void;
  readonly resolve: () => void;
  readonly owner: object | null;
}

export interface TweenOptions {
  readonly duration: number;
  readonly ease?: Ease;
  readonly delay?: number;
  /** Tweens with the same owner can be cancelled together (e.g. when a mesh is disposed). */
  readonly owner?: object;
}

/**
 * Runs tweens on the frame clock. A tween's promise resolves when it finishes or is cancelled, so
 * game flow can await animations without ever hanging.
 */
export class Animator {
  private tweens: Tween[] = [];
  /** Multiplies every duration; reduced-motion mode sets it low so feedback stays but is brief. */
  speed = 1;

  tween(options: TweenOptions, update: (k: number, raw: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const duration = Math.max(0, options.duration * this.speed);
      this.tweens.push({
        elapsed: 0,
        delay: (options.delay ?? 0) * this.speed,
        duration,
        ease: options.ease ?? ease.outCubic,
        update,
        resolve,
        owner: options.owner ?? null,
      });
    });
  }

  wait(seconds: number): Promise<void> {
    return this.tween({ duration: seconds, ease: ease.linear }, () => undefined);
  }

  update(dt: number): void {
    if (this.tweens.length === 0) return;
    const finished: Tween[] = [];
    for (const t of this.tweens) {
      t.elapsed += dt;
      const local = t.elapsed - t.delay;
      if (local < 0) continue;
      const raw = t.duration === 0 ? 1 : Math.min(1, local / t.duration);
      t.update(t.ease(raw), raw);
      if (raw >= 1) finished.push(t);
    }
    if (finished.length === 0) return;
    this.tweens = this.tweens.filter((t) => !finished.includes(t));
    for (const t of finished) t.resolve();
  }

  /** Stops tweens of one owner (or all), resolving their promises without a final update. */
  cancel(owner?: object): void {
    const stopped = owner ? this.tweens.filter((t) => t.owner === owner) : this.tweens;
    this.tweens = owner ? this.tweens.filter((t) => t.owner !== owner) : [];
    for (const t of stopped) t.resolve();
  }

  get active(): number {
    return this.tweens.length;
  }
}

/** Critically-tunable damped spring for one value; call step each frame. */
export class Spring {
  value: number;
  velocity = 0;
  target: number;

  constructor(
    value: number,
    readonly stiffness = 220,
    readonly damping = 16,
  ) {
    this.value = value;
    this.target = value;
  }

  /** Semi-implicit Euler with sub-steps so a long frame cannot explode the spring. */
  step(dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = this.stiffness * (this.target - this.value) - this.damping * this.velocity;
      this.velocity += force * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }

  kick(velocity: number): void {
    this.velocity += velocity;
  }

  get settled(): boolean {
    return Math.abs(this.velocity) < 1e-3 && Math.abs(this.target - this.value) < 1e-3;
  }
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Height of a parabolic hop at t in 0..1 peaking at 1. */
export const hop = (t: number): number => 4 * t * (1 - t);
