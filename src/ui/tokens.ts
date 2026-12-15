/**
 * Design tokens: the single source for colours, type, spacing, radii, elevation and motion.
 * CSS reads them as custom properties (see applyTokens); the 3D theme reads the palette directly.
 */
export const palette = {
  cobalt: '#2457c5',
  cobaltDeep: '#163a8a',
  cobaltLight: '#6b98f2',
  turquoise: '#1fb5b0',
  turquoiseDeep: '#13807c',
  turquoiseLight: '#8be8df',
  tulip: '#d32f36',
  tulipDeep: '#94181f',
  tulipLight: '#f2777b',
  gold: '#f5b82e',
  goldDeep: '#b97c0c',
  goldLight: '#ffe38f',
  emerald: '#1b9150',
  emeraldDeep: '#0f6334',
  emeraldLight: '#6fd69a',
  orange: '#d9601a',
  orangeDeep: '#9c3f0b',
  orangeLight: '#ffad6b',
  cream: '#fff6e5',
  creamDeep: '#f0dfbf',
  ink: '#20263a',
  inkSoft: '#4a5168',
  white: '#ffffff',
  skyTop: '#4f8fe8',
  skyBottom: '#1f3f7a',
  grout: '#ece6da',
  screed: '#a39b8e',
  wood: '#c98a52',
  woodDeep: '#8f5a2c',
} as const;

export type PaletteColor = keyof typeof palette;

export const semantic = {
  textOnDark: palette.white,
  textOnLight: palette.ink,
  textMuted: palette.inkSoft,
  panel: palette.cream,
  panelEdge: palette.goldDeep,
  panelFrame: palette.gold,
  perfect: palette.gold,
  good: palette.emerald,
  miss: palette.orange,
  danger: palette.tulip,
  focus: palette.goldLight,
} as const;

export interface ButtonTone {
  readonly face: string;
  readonly deep: string;
  readonly light: string;
  readonly text: string;
}

/** Button faces: label text is bold and at least 20px, so 3:1 contrast meets WCAG AA (large text). */
export const buttonTones = {
  primary: {
    face: palette.emerald,
    deep: palette.emeraldDeep,
    light: palette.emeraldLight,
    text: palette.white,
  },
  secondary: {
    face: palette.cobalt,
    deep: palette.cobaltDeep,
    light: palette.cobaltLight,
    text: palette.white,
  },
  warm: { face: palette.orange, deep: palette.orangeDeep, light: palette.orangeLight, text: palette.white },
  gold: { face: palette.gold, deep: palette.goldDeep, light: palette.goldLight, text: palette.ink },
  danger: { face: palette.tulip, deep: palette.tulipDeep, light: palette.tulipLight, text: palette.white },
} as const satisfies Record<string, ButtonTone>;

export type ButtonToneName = keyof typeof buttonTones;

export const typography = {
  family: "'Baloo 2', 'Trebuchet MS', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  weightBold: 700,
  weightHeavy: 800,
  size: { xs: 13, sm: 15, md: 17, lg: 21, xl: 28, xxl: 38, display: 50 },
  lineHeight: { tight: 1.05, normal: 1.3 },
} as const;

export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const elevation = {
  /** Depth of the solid lip under a 3D button. */
  buttonLip: 6,
  buttonLipPressed: 2,
  panel: '0 10px 0 rgba(20, 24, 40, 0.35), 0 18px 40px rgba(10, 14, 30, 0.35)',
  card: '0 5px 0 rgba(20, 24, 40, 0.25)',
  textStroke: '0 2px 0 rgba(20, 24, 40, 0.55), 0 0 2px rgba(20, 24, 40, 0.6)',
} as const;

export const motion = {
  fast: 120,
  base: 220,
  slow: 420,
  springEasing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  outEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

export const layout = {
  /** Minimum touch target (WCAG 2.5.5 suggests 44px; we use more for thumbs). */
  touchTarget: 52,
  hudHeight: 64,
  toolbarHeight: 88,
  maxContentWidth: 480,
} as const;

export const zIndex = { canvas: 0, hud: 10, overlay: 20, modal: 30, toast: 40 } as const;

function cssVars(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(palette)) vars[`--c-${k}`] = v;
  for (const [k, v] of Object.entries(semantic)) vars[`--s-${k}`] = v;
  for (const [name, tone] of Object.entries(buttonTones)) {
    vars[`--btn-${name}-face`] = tone.face;
    vars[`--btn-${name}-deep`] = tone.deep;
    vars[`--btn-${name}-light`] = tone.light;
    vars[`--btn-${name}-text`] = tone.text;
  }
  vars['--font'] = typography.family;
  vars['--w-bold'] = String(typography.weightBold);
  vars['--w-heavy'] = String(typography.weightHeavy);
  for (const [k, v] of Object.entries(typography.size)) vars[`--fs-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(spacing)) vars[`--sp-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(radius)) vars[`--r-${k}`] = `${v}px`;
  vars['--lip'] = `${elevation.buttonLip}px`;
  vars['--lip-pressed'] = `${elevation.buttonLipPressed}px`;
  vars['--shadow-panel'] = elevation.panel;
  vars['--shadow-card'] = elevation.card;
  vars['--text-stroke'] = elevation.textStroke;
  vars['--t-fast'] = `${motion.fast}ms`;
  vars['--t-base'] = `${motion.base}ms`;
  vars['--t-slow'] = `${motion.slow}ms`;
  vars['--ease-spring'] = motion.springEasing;
  vars['--ease-out'] = motion.outEasing;
  vars['--touch'] = `${layout.touchTarget}px`;
  vars['--hud-h'] = `${layout.hudHeight}px`;
  vars['--toolbar-h'] = `${layout.toolbarHeight}px`;
  vars['--max-w'] = `${layout.maxContentWidth}px`;
  for (const [k, v] of Object.entries(zIndex)) vars[`--z-${k}`] = String(v);
  return vars;
}

export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(cssVars())) root.style.setProperty(name, value);
}
