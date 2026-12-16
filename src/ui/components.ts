import { t } from '../i18n';
import { renderScale } from './scale';
import type { ButtonToneName } from './tokens';
import type { Child } from './dom';
import { h, nextFrame, sleep } from './dom';
import type { IconName } from './icons';
import { ICONS } from './icons';

/** Called on every button press (click sound, light haptic); set by the app. */
let pressFeedback: () => void = () => undefined;
export function setPressFeedback(fn: () => void): void {
  pressFeedback = fn;
}

/**
 * An inline SVG icon. Extra classes are added to the base `icon` class (never replace it): the
 * base class is what centres the glyph instead of letting it sit on a text baseline.
 */
export const icon = (name: IconName, className = ''): HTMLSpanElement =>
  h('span', { class: className && className !== 'icon' ? `icon ${className}` : 'icon', html: ICONS[name] });

export interface ButtonOptions {
  readonly label?: string;
  readonly icon?: IconName;
  readonly tone?: ButtonToneName;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly ariaLabel?: string;
  readonly badge?: string;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly disabled?: boolean;
}

/** Chunky 3D button: a solid lip below, a highlight on top, a squash when pressed. */
export function button(o: ButtonOptions): HTMLButtonElement {
  const el = h(
    'button',
    {
      class: `btn btn--${o.tone ?? 'primary'} btn--${o.size ?? 'md'}${o.label ? '' : ' btn--icon'}${o.className ? ` ${o.className}` : ''}`,
      attrs: {
        type: 'button',
        'aria-label': o.ariaLabel ?? (o.label ? undefined : o.icon),
        disabled: o.disabled,
      },
      on: {
        click: () => {
          if (el.disabled) return;
          pressFeedback();
          o.onClick?.();
        },
      },
    },
    o.icon ? icon(o.icon) : null,
    o.label ? h('span', { class: 'btn__label', text: o.label }) : null,
    o.badge ? h('span', { class: 'btn__badge', text: o.badge }) : null,
  );
  return el;
}

export function setBadge(btn: HTMLElement, text: string | null): void {
  let badge = btn.querySelector<HTMLElement>('.btn__badge');
  if (!text) {
    badge?.remove();
    return;
  }
  if (!badge) {
    badge = h('span', { class: 'btn__badge' });
    btn.appendChild(badge);
  }
  badge.textContent = text;
}

// ---- Modal panels ----------------------------------------------------------------------------

export interface PanelOptions {
  readonly title: string;
  readonly body?: Child | Child[];
  readonly actions?: HTMLElement[];
  readonly dismissible?: boolean;
  readonly className?: string;
  readonly onClose?: () => void;
}

export interface PanelHandle {
  readonly root: HTMLElement;
  readonly panel: HTMLElement;
  close(): Promise<void>;
}

let layer: HTMLElement | null = null;
export function setOverlayLayer(el: HTMLElement): void {
  layer = el;
}

/** A gold-framed modal panel over a dimmed backdrop. Focus moves into it and returns on close. */
export function openPanel(o: PanelOptions): PanelHandle {
  const host = layer ?? document.body;
  const previous = document.activeElement as HTMLElement | null;
  const titleId = `panel-title-${Math.random().toString(36).slice(2, 8)}`;
  const body = Array.isArray(o.body) ? o.body : [o.body];
  const panel = h(
    'div',
    {
      class: `panel${o.className ? ` ${o.className}` : ''}`,
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    },
    h(
      'div',
      { class: 'panel__ribbon' },
      h('h2', { class: 'panel__title', text: o.title, attrs: { id: titleId } }),
    ),
    h('div', { class: 'panel__body' }, ...body),
    o.actions && o.actions.length > 0 ? h('div', { class: 'panel__actions' }, ...o.actions) : null,
  );
  const root = h('div', { class: 'modal' }, h('div', { class: 'modal__backdrop' }), panel);
  let closed = false;
  const handle: PanelHandle = {
    root,
    panel,
    close: async () => {
      if (closed) return;
      closed = true;
      root.classList.remove('is-open');
      document.removeEventListener('keydown', onKey);
      await sleep(180);
      root.remove();
      previous?.focus?.();
      o.onClose?.();
    },
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && o.dismissible !== false) void handle.close();
  };
  if (o.dismissible !== false) {
    const closeBtn = button({
      icon: 'close',
      tone: 'danger',
      size: 'sm',
      ariaLabel: 'close',
      className: 'panel__close',
      onClick: () => void handle.close(),
    });
    panel.appendChild(closeBtn);
    root.querySelector('.modal__backdrop')?.addEventListener('click', () => void handle.close());
  }
  document.addEventListener('keydown', onKey);
  host.appendChild(root);
  void nextFrame().then(() => {
    root.classList.add('is-open');
    (
      panel.querySelector<HTMLElement>('.panel__actions button') ?? panel.querySelector<HTMLElement>('button')
    )?.focus({ preventScroll: true });
  });
  return handle;
}

// ---- Toasts, floating text, live region --------------------------------------------------------

let liveRegion: HTMLElement | null = null;
export function setLiveRegion(el: HTMLElement): void {
  liveRegion = el;
}

/** Screen-reader announcement (polite). */
export function announce(text: string): void {
  if (!liveRegion) return;
  liveRegion.textContent = '';
  liveRegion.textContent = text;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(text: string, tone: 'info' | 'warn' | 'good' = 'info', ms = 1800): void {
  const host = layer ?? document.body;
  host.querySelector('.toast')?.remove();
  const el = h('div', { class: `toast toast--${tone}`, text, attrs: { role: 'status' } });
  host.appendChild(el);
  void nextFrame().then(() => el.classList.add('is-open'));
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('is-open');
    setTimeout(() => el.remove(), 250);
  }, ms);
  announce(text);
}

/**
 * Client (viewport) pixels to pixels inside `el`. The game column is centred on wide screens, so
 * points from the 3D view must be shifted before they position DOM inside it.
 */
export function clientToLocal(el: HTMLElement, x: number, y: number): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  const scale = renderScale(el);
  return { x: (x - rect.left) / scale, y: (y - rect.top) / scale };
}

/** Bouncy text that rises from a screen point and fades ("Mukemmel!", "+3"). */
export function floatText(
  x: number,
  y: number,
  text: string,
  tone: 'perfect' | 'good' | 'miss' | 'coin' = 'good',
): void {
  const host = layer ?? document.body;
  const local = clientToLocal(host, x, y);
  const el = h('div', {
    class: `float float--${tone}`,
    text,
    style: { left: `${local.x}px`, top: `${local.y}px` },
    attrs: { 'aria-hidden': 'true' },
  });
  host.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

export function starRow(count: number, total = 3, className = 'stars'): HTMLElement {
  return h(
    'div',
    { class: className, attrs: { role: 'img', 'aria-label': `${count}/${total}` } },
    ...Array.from({ length: total }, (_, i) => icon('star', `star${i < count ? ' is-on' : ''}`)),
  );
}

/** Switch row for settings (role=switch so screen readers announce on/off). */
export function toggleRow(
  label: string,
  iconName: IconName,
  value: boolean,
  onChange: (v: boolean) => void,
): HTMLElement {
  const sw = h(
    'button',
    {
      class: `switch${value ? ' is-on' : ''}`,
      attrs: { type: 'button', role: 'switch', 'aria-checked': String(value), 'aria-label': label },
    },
    h('span', { class: 'switch__knob' }),
  );
  sw.addEventListener('click', () => {
    const next = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(next));
    sw.classList.toggle('is-on', next);
    pressFeedback();
    onChange(next);
  });
  return h(
    'div',
    { class: 'row' },
    icon(iconName, 'row__icon'),
    h('span', { class: 'row__label', text: label }),
    sw,
  );
}

/**
 * Volume slider row (0..1 shown as 0..100 %). `onInput` runs while dragging, `onCommit` once
 * the thumb is let go (to play a sample at the new level).
 */
export function sliderRow(
  label: string,
  iconName: IconName,
  value: number,
  onInput: (v: number) => void,
  onCommit?: (v: number) => void,
): HTMLElement {
  const readout = h('span', { class: 'row__value' });
  const input = h('input', {
    class: 'slider',
    attrs: { type: 'range', min: 0, max: 100, step: 5, 'aria-label': label },
  });
  const paint = (n: number): void => {
    const text = t('settings.volume', { n });
    readout.textContent = text;
    input.setAttribute('aria-valuetext', text);
    input.style.setProperty('--fill', `${n}%`);
  };
  input.value = String(Math.round(Math.min(1, Math.max(0, value)) * 20) * 5);
  paint(Number(input.value));
  input.addEventListener('input', () => {
    const n = Number(input.value);
    paint(n);
    onInput(n / 100);
  });
  input.addEventListener('change', () => onCommit?.(Number(input.value) / 100));
  return h(
    'div',
    { class: 'row row--slider' },
    icon(iconName, 'row__icon'),
    h('span', { class: 'row__label', text: label }),
    readout,
    input,
  );
}

/**
 * Sound and music volume rows, shared by the pause menu and settings. A level of 0 also switches
 * the channel off, so the saved on/off flags and the sliders never disagree.
 */
export function volumeRows(
  settings: { sound: boolean; music: boolean; soundVolume: number; musicVolume: number },
  change: (patch: { sound?: boolean; music?: boolean; soundVolume?: number; musicVolume?: number }) => void,
  sample: () => void,
): HTMLElement[] {
  return [
    sliderRow(
      t('settings.sound'),
      'sound',
      settings.sound ? settings.soundVolume : 0,
      (v) => change({ soundVolume: v, sound: v > 0 }),
      (v) => {
        if (v > 0) sample();
      },
    ),
    sliderRow(t('settings.music'), 'music', settings.music ? settings.musicVolume : 0, (v) =>
      change({ musicVolume: v, music: v > 0 }),
    ),
  ];
}

/**
 * Makes a sideways list usable with a mouse as well as a finger: drag it, turn the wheel, use the
 * Previous/Next buttons, or the arrow keys between its buttons. Touch keeps native scrolling.
 * Returns a wrapper holding the arrows and the list.
 */
export function horizontalScroller(list: HTMLElement): HTMLElement {
  let drag: { id: number; x: number; left: number; moved: boolean; scale: number } | null = null;
  let swallowClick = false;
  list.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, left: list.scrollLeft, moved: false, scale: renderScale(list) };
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / drag.scale;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      list.setPointerCapture(e.pointerId);
      list.classList.add('is-dragging');
    }
    if (drag.moved) list.scrollLeft = drag.left - dx;
  });
  const end = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    list.classList.remove('is-dragging');
    if (!moved) return;
    // The click that follows a drag must not pick the card under the pointer.
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 0);
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
  // A native image drag would steal the pointer and stop the scroll mid-way.
  list.addEventListener('dragstart', (e) => e.preventDefault());
  list.addEventListener(
    'click',
    (e) => {
      if (!swallowClick) return;
      e.stopPropagation();
      e.preventDefault();
    },
    { capture: true },
  );
  list.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || list.scrollWidth <= list.clientWidth) return;
      e.preventDefault();
      list.scrollBy({ left: e.deltaY, behavior: 'auto' });
    },
    { passive: false },
  );
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const items = [...list.querySelectorAll<HTMLElement>('button')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const to = items[Math.min(items.length - 1, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)))];
    e.preventDefault();
    to.focus();
    to.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  });

  const page = (dir: 1 | -1): void =>
    list.scrollBy({ left: dir * list.clientWidth * 0.8, behavior: 'smooth' });
  const prev = button({
    icon: 'next',
    tone: 'secondary',
    size: 'sm',
    ariaLabel: t('common.prev'),
    className: 'hscroll__arrow hscroll__arrow--prev',
    onClick: () => page(-1),
  });
  const next = button({
    icon: 'next',
    tone: 'secondary',
    size: 'sm',
    ariaLabel: t('common.next'),
    className: 'hscroll__arrow hscroll__arrow--next',
    onClick: () => page(1),
  });
  const update = (): void => {
    const max = list.scrollWidth - list.clientWidth;
    prev.disabled = list.scrollLeft <= 2;
    next.disabled = list.scrollLeft >= max - 2;
  };
  list.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(list);
  return h('div', { class: 'hscroll' }, prev, list, next);
}

/** Segmented choice (radio group). */
export function segmented<T extends string>(
  label: string,
  options: readonly { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): HTMLElement {
  const group = h('div', { class: 'segmented', attrs: { role: 'radiogroup', 'aria-label': label } });
  const buttons = options.map((opt) => {
    const b = h('button', {
      class: `segmented__item${opt.value === value ? ' is-on' : ''}`,
      text: opt.label,
      attrs: { type: 'button', role: 'radio', 'aria-checked': String(opt.value === value) },
    });
    b.addEventListener('click', () => {
      for (const other of buttons) {
        other.classList.toggle('is-on', other === b);
        other.setAttribute('aria-checked', String(other === b));
      }
      pressFeedback();
      onChange(opt.value);
    });
    return b;
  });
  for (const b of buttons) group.appendChild(b);
  return h('div', { class: 'row row--stack' }, h('span', { class: 'row__label', text: label }), group);
}
