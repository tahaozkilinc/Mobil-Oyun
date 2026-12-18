import { clientToLocal } from './components';

const SVG = 'http://www.w3.org/2000/svg';
/** Trail points closer than this (layout px) are merged, which keeps long strokes cheap. */
const MIN_STEP = 4;
/** At most this many trail points are kept; older ones are thinned out. */
const MAX_POINTS = 160;
/** The finished stroke lingers this long after the finger lifts, so the cut can be read (ms). */
const LEAVE_MS = 650;

/**
 * Where the finger went down for a cut and where it went: a ring at the start, the finger's own
 * path, and a dot under the finger. The snapped cut line on the tile is drawn by the 3D view; this
 * only shows what the hand did, so the start of a cut is never a guess.
 */
export class FingerTrace {
  readonly el: SVGSVGElement;
  private readonly path: SVGPolylineElement;
  private readonly shadow: SVGPolylineElement;
  private readonly band: SVGLineElement;
  private readonly start: SVGGElement;
  private readonly tip: SVGCircleElement;
  private points: { x: number; y: number }[] = [];
  private hideTimer = 0;

  constructor(private readonly host: () => HTMLElement) {
    this.el = document.createElementNS(SVG, 'svg');
    this.el.setAttribute('class', 'finger-trace');
    this.el.setAttribute('aria-hidden', 'true');
    // A faint straight band from the start to the finger shows the cut as one clean stroke; the
    // finger's own path is drawn over it, outlined so it reads on any tile.
    this.band = document.createElementNS(SVG, 'line');
    this.band.setAttribute('class', 'finger-trace__band');
    this.shadow = document.createElementNS(SVG, 'polyline');
    this.shadow.setAttribute('class', 'finger-trace__shadow');
    this.path = document.createElementNS(SVG, 'polyline');
    this.path.setAttribute('class', 'finger-trace__path');
    this.start = document.createElementNS(SVG, 'g');
    this.start.setAttribute('class', 'finger-trace__start');
    const ring = document.createElementNS(SVG, 'circle');
    ring.setAttribute('class', 'finger-trace__ring');
    ring.setAttribute('r', '17');
    const pulse = document.createElementNS(SVG, 'circle');
    pulse.setAttribute('class', 'finger-trace__pulse');
    pulse.setAttribute('r', '17');
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('class', 'finger-trace__dot');
    dot.setAttribute('r', '6');
    this.start.append(pulse, ring, dot);
    this.tip = document.createElementNS(SVG, 'circle');
    this.tip.setAttribute('class', 'finger-trace__tip');
    this.tip.setAttribute('r', '9');
    this.el.append(this.band, this.shadow, this.path, this.start, this.tip);
  }

  update(phase: 'start' | 'move' | 'end', x = 0, y = 0): void {
    if (phase === 'end') {
      if (this.points.length === 0) return;
      this.points = [];
      this.el.classList.remove('is-on');
      this.el.classList.add('is-leaving');
      window.clearTimeout(this.hideTimer);
      this.hideTimer = window.setTimeout(() => this.el.classList.remove('is-leaving'), LEAVE_MS);
      return;
    }
    const p = clientToLocal(this.host(), x, y);
    if (phase === 'start') {
      window.clearTimeout(this.hideTimer);
      this.points = [p];
      this.start.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      this.el.classList.remove('is-leaving', 'is-moving');
      // Restart the pulse animation for this touch.
      void this.el.getBoundingClientRect();
      this.el.classList.add('is-on');
    } else {
      if (this.points.length === 0) return;
      const last = this.points[this.points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < MIN_STEP) return;
      this.points.push(p);
      if (this.points.length > MAX_POINTS)
        this.points = this.points.filter((_, i) => i % 2 === 0 || i === this.points.length - 1);
      this.el.classList.add('is-moving');
    }
    const pts = this.points.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
    this.path.setAttribute('points', pts);
    this.shadow.setAttribute('points', pts);
    const first = this.points[0];
    this.band.setAttribute('x1', first.x.toFixed(1));
    this.band.setAttribute('y1', first.y.toFixed(1));
    this.band.setAttribute('x2', p.x.toFixed(1));
    this.band.setAttribute('y2', p.y.toFixed(1));
    this.tip.setAttribute('cx', p.x.toFixed(1));
    this.tip.setAttribute('cy', p.y.toFixed(1));
  }
}
