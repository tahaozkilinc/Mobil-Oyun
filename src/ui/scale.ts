/**
 * One scale factor for the whole DOM interface, so the game sits right on every screen.
 *
 * The phone layout is designed for at least 360 x 640 CSS pixels. Smaller windows (small or old
 * phones, a large "display size" setting, split screen) draw the whole interface smaller instead of
 * letting it overflow; big windows (tablets, unfolded foldables) draw it a little larger. The 3D
 * canvas is never scaled: screens measure where their HUD and toolbar really are and keep the camera
 * clear of them.
 */

const DESIGN_MIN_WIDTH = 360;
const DESIGN_MIN_HEIGHT = 640;
/** Windows larger than this in both directions grow the interface. */
const GROW_WIDTH = 440;
const GROW_HEIGHT = 900;
const MIN_SCALE = 0.55;
const MAX_SCALE = 1.4;

let current = 1;

export function computeUiScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1;
  const fit = Math.min(width / DESIGN_MIN_WIDTH, height / DESIGN_MIN_HEIGHT);
  const raw =
    fit < 1
      ? Math.max(MIN_SCALE, fit)
      : Math.min(MAX_SCALE, Math.max(1, Math.min(width / GROW_WIDTH, height / GROW_HEIGHT)));
  // Whole hundredths keep text crisp and stop sub-pixel jitter while a window is resized.
  return Math.floor(raw * 100) / 100;
}

/** The interface scale in use now. */
export const uiScale = (): number => current;

/**
 * Measures the game area and sets `--ui-scale` on it, plus `--ui-h`: the height the interface is
 * laid out in (use it where `100vh` would be wrong once the interface is scaled).
 */
export function applyUiScale(root: HTMLElement): void {
  const next = computeUiScale(root.clientWidth, root.clientHeight);
  current = next;
  root.style.setProperty('--ui-scale', String(next));
  root.style.setProperty('--ui-h', `${Math.round(root.clientHeight / next)}px`);
}

/** How much larger an element is drawn than it is laid out (1 unless an ancestor is scaled). */
export function renderScale(el: HTMLElement): number {
  const width = el.offsetWidth;
  if (width <= 0) return 1;
  const drawn = el.getBoundingClientRect().width;
  return drawn > 0 ? drawn / width : 1;
}
