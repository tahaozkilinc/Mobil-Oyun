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

export const icon = (name: IconName, className = 'icon'): HTMLSpanElement =>
  h('span', { class: className, html: ICONS[name] });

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
  return { x: x - rect.left, y: y - rect.top };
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
