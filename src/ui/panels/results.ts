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
    body: [stars, best, banner, reaction, stats, h('div', { class: 'result-coinline' }, coinRow, doubleBtn)],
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
