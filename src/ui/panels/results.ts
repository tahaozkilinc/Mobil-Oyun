import type { AppServices } from '../../app/types';
import type { LevelOutcome } from '../../game/GameController';
import { t } from '../../i18n';
import type { PanelHandle } from '../components';
import { button, icon, openPanel, toast } from '../components';
import { h, sleep } from '../dom';

export interface ResultsOptions {
  readonly outcome: LevelOutcome;
  readonly coins: number;
  readonly slotCount: number;
  readonly newBest: boolean;
  readonly roomName: string;
  readonly reaction?: { readonly portrait: Element; readonly line: string };
  /** Extra celebration line, e.g. a finished house and its bonus. */
  readonly banner?: string;
  readonly onNext?: () => void;
  readonly onReplay: () => void;
  readonly onHome: () => void;
  /** Rewarded "double coins"; resolves with the extra coins granted (0 if declined). */
  readonly onDouble?: () => Promise<number>;
  readonly nextLabel?: string;
}

/** The end-of-level card: stars pop in one by one, the customer reacts, coins count up. */
export function openResults(app: AppServices, o: ResultsOptions): PanelHandle {
  const r = o.outcome.result;
  const stars = h(
    'div',
    { class: 'result-stars', attrs: { role: 'img', 'aria-label': t('results.starsLabel', { n: r.stars }) } },
    ...[0, 1, 2].map((i) => icon('star', `result-star result-star--${i}`)),
  );
  const coinValue = h('span', { class: 'result-coins__value', text: t('results.coins', { n: 0 }) });
  const coinRow = h('div', { class: 'result-coins' }, icon('coin', 'result-coins__icon'), coinValue);
  const statRow = (label: string, value: string): HTMLElement =>
    h('div', { class: 'result-row' }, h('span', { text: label }), h('strong', { text: value }));
  const stats = h(
    'div',
    { class: 'result-stats' },
    statRow(t('results.perfect'), `${r.perfectCount}/${o.slotCount}`),
    statRow(t('results.cuts'), t('results.cutsValue', { n: r.cuts, par: r.parCuts })),
    statRow(t('results.waste'), t('results.wasteValue', { pct: Math.round(r.waste * 100) })),
  );
  const reaction = o.reaction
    ? h(
        'div',
        { class: 'reaction' },
        o.reaction.portrait,
        h('div', { class: 'reaction__bubble', text: o.reaction.line }),
      )
    : null;
  const best = o.newBest ? h('div', { class: 'result-best', text: t('results.newBest') }) : null;
  const banner = o.banner ? h('div', { class: 'result-banner', text: o.banner }) : null;

  const actions: HTMLButtonElement[] = [];
  let doubleBtn: HTMLButtonElement | null = null;
  if (o.onDouble) {
    const onDouble = o.onDouble;
    doubleBtn = button({
      label: t('results.double'),
      icon: 'ad',
      tone: 'gold',
      size: 'sm',
      className: 'result-double',
      onClick: () => {
        if (!doubleBtn) return;
        doubleBtn.disabled = true;
        void onDouble().then((extra) => {
          if (extra > 0) {
            void countUp(coinValue, o.coins, o.coins + extra, app);
            toast(t('results.doubled'), 'good');
            doubleBtn?.remove();
          } else if (doubleBtn) doubleBtn.disabled = false;
        });
      },
    });
  }
  const compare = button({
    label: t('results.compare'),
    icon: 'eye',
    tone: 'secondary',
    size: 'sm',
    onClick: () => openBeforeAfter(app, o.outcome, o.roomName, r.stars),
  });
  const replay = button({
    icon: 'restart',
    tone: 'warm',
    ariaLabel: t('results.replay'),
    onClick: () => close(o.onReplay),
  });
  const home = button({
    icon: 'home',
    tone: 'secondary',
    ariaLabel: t('pause.quit'),
    onClick: () => close(o.onHome),
  });
  actions.push(home, replay);
  if (o.onNext) {
    const onNext = o.onNext;
    actions.push(
      button({
        label: o.nextLabel ?? t('results.next'),
        icon: 'next',
        tone: 'primary',
        size: 'lg',
        onClick: () => close(onNext),
      }),
    );
  }

  const panel = openPanel({
    title: t('results.title'),
    body: [
      stars,
      best,
      banner,
      reaction,
      stats,
      h('div', { class: 'result-coinline' }, coinRow, doubleBtn),
      h('div', { class: 'result-compare' }, compare),
    ],
    actions,
    dismissible: false,
    className: 'panel--results',
  });
  const close = (next: () => void): void => {
    void panel.close();
    next();
  };

  void (async () => {
    await sleep(350);
    for (let i = 0; i < r.stars; i++) {
      stars.children[i]?.classList.add('is-on');
      app.audio.star(i);
      app.haptics.play('select');
      await sleep(330);
    }
    await countUp(coinValue, 0, o.coins, app);
  })();
  return panel;
}

async function countUp(el: HTMLElement, from: number, to: number, app: AppServices): Promise<void> {
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    el.textContent = t('results.coins', { n: Math.round(from + ((to - from) * i) / steps) });
    if (i % 3 === 0) app.audio.coin();
    await sleep(40);
  }
}

/** Side-by-side before/after with a draggable divider, plus sharing. */
export function openBeforeAfter(
  app: AppServices,
  outcome: LevelOutcome,
  roomName: string,
  stars: number,
): void {
  if (!outcome.before || !outcome.after) return;
  const before = h('img', {
    class: 'ba__img ba__img--before',
    attrs: { src: outcome.before, alt: t('results.before') },
  });
  const after = h('img', { class: 'ba__img', attrs: { src: outcome.after, alt: t('results.after') } });
  const slider = h('input', {
    class: 'ba__range',
    attrs: { type: 'range', min: 0, max: 100, value: 50, 'aria-label': t('results.compare') },
  });
  const frame = h(
    'div',
    { class: 'ba', style: { '--split': '50%' } },
    after,
    before,
    h('div', { class: 'ba__line' }),
    h('span', { class: 'ba__tag ba__tag--before', text: t('results.before') }),
    h('span', { class: 'ba__tag ba__tag--after', text: t('results.after') }),
    slider,
  );
  slider.addEventListener('input', () => frame.style.setProperty('--split', `${slider.value}%`));
  const share = button({
    label: t('results.share'),
    icon: 'share',
    tone: 'primary',
    onClick: () => void shareComparison(outcome, roomName, stars),
  });
  openPanel({ title: t('results.compare'), body: frame, actions: [share], className: 'panel--ba' });
  void app;
}

async function shareComparison(outcome: LevelOutcome, roomName: string, stars: number): Promise<void> {
  const blob = await composeComparison(outcome);
  if (!blob) return;
  const text = t('results.shareText', { room: roomName, stars });
  const file = new File([blob], 'fayans-ustasi.jpg', { type: 'image/jpeg' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return;
    }
  } catch {
    // The user closed the share sheet or the platform refused; fall back to a download.
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { attrs: { href: url, download: 'fayans-ustasi.jpg' } });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(t('results.saved'), 'good');
}

/** One share picture: before and after next to each other with labels. */
async function composeComparison(outcome: LevelOutcome): Promise<Blob | null> {
  if (!outcome.before || !outcome.after) return null;
  const load = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  const [a, b] = await Promise.all([load(outcome.before), load(outcome.after)]);
  const pad = 24;
  const label = 64;
  const w = a.width + b.width + pad * 3;
  const hgt = Math.max(a.height, b.height) + pad * 2 + label;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = hgt;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff6e5';
  g.fillRect(0, 0, w, hgt);
  g.drawImage(a, pad, pad + label);
  g.drawImage(b, a.width + pad * 2, pad + label);
  g.fillStyle = '#20263a';
  g.font = "800 40px 'Baloo 2', sans-serif";
  g.textAlign = 'center';
  g.fillText(t('results.before'), pad + a.width / 2, pad + 44);
  g.fillText(t('results.after'), a.width + pad * 2 + b.width / 2, pad + 44);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9));
}
