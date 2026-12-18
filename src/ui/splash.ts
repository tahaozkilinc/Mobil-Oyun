import { t } from '../i18n';
import { h } from './dom';

const SVG = 'http://www.w3.org/2000/svg';
/** Full intro length; the game loads underneath, so this is not added to the start-up time. */
const SPLASH_MS = 2300;
const SPLASH_REDUCED_MS = 900;
/** Fade-out length, kept in step with .splash.is-leaving in screens.css. */
const LEAVE_MS = 420;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** The mark: four glazed tiles laid in a square, then one clean diagonal cut across them. */
function emblem(): SVGSVGElement {
  const root = svg('svg', { class: 'splash__mark', viewBox: '0 0 120 120', 'aria-hidden': 'true' });
  const defs = svg('defs', {});
  const glaze = svg('linearGradient', { id: 'splash-glaze', x1: '0', y1: '0', x2: '0', y2: '1' });
  glaze.append(
    svg('stop', { offset: '0', 'stop-color': '#fffaf0' }),
    svg('stop', { offset: '1', 'stop-color': '#f1dfb8' }),
  );
  defs.append(glaze);
  root.append(defs);
  const cells: [number, number][] = [
    [8, 8],
    [62, 8],
    [8, 62],
    [62, 62],
  ];
  cells.forEach(([x, y], i) => {
    const tile = svg('rect', {
      class: 'splash__tile',
      x: String(x),
      y: String(y),
      width: '50',
      height: '50',
      rx: '9',
      fill: 'url(#splash-glaze)',
    });
    tile.style.setProperty('--i', String(i));
    root.append(tile);
  });
  root.append(
    svg('line', { class: 'splash__cut', x1: '14', y1: '106', x2: '106', y2: '14', pathLength: '1' }),
  );
  return root;
}

/**
 * Opening title: the tiles settle, the cut is drawn, the name comes up, then it all fades into the
 * home screen. A tap skips it. It plays while the game loads, and only once per launch.
 */
export function playSplash(host: HTMLElement): Promise<void> {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const el = h(
    'div',
    { class: reduced ? 'splash splash--still' : 'splash', attrs: { role: 'presentation' } },
    h(
      'div',
      { class: 'splash__center' },
      emblem(),
      h('h1', { class: 'splash__title', text: t('app.title') }),
      h('p', { class: 'splash__tagline', text: t('app.tagline') }),
    ),
  );
  host.appendChild(el);
  return new Promise((resolve) => {
    let done = false;
    const leave = (): void => {
      if (done) return;
      done = true;
      el.classList.add('is-leaving');
      window.setTimeout(() => {
        el.remove();
        resolve();
      }, LEAVE_MS);
    };
    const timer = window.setTimeout(leave, reduced ? SPLASH_REDUCED_MS : SPLASH_MS);
    el.addEventListener(
      'pointerdown',
      () => {
        window.clearTimeout(timer);
        leave();
      },
      { once: true },
    );
  });
}

/** Test runs and direct level links open straight into the game. */
export function splashWanted(search: string): boolean {
  const p = new URLSearchParams(search);
  return !p.has('autotest') && !p.has('level') && !p.has('nosplash');
}
