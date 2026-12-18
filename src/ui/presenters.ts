import { t } from '../i18n';
import type { MessageKey } from '../i18n';
import type { AdPresenter } from '../services/ads';
import type { Product, PurchaseConfirmer } from '../services/purchases';
import { button, openPanel, toast } from './components';
import { h, nextFrame } from './dom';

/** Stand-in ad screen for the mock ad network: clearly labelled, closable, a few seconds long. */
export class MockAdPresenter implements AdPresenter {
  constructor(private readonly host: HTMLElement) {}

  present(kind: 'rewarded' | 'interstitial', seconds: number): Promise<boolean> {
    return new Promise((resolve) => {
      const counter = h('div', { class: 'ad-mock__count' });
      const bar = h('div', { class: 'ad-mock__bar' }, h('div', { class: 'ad-mock__fill' }));
      let left = seconds;
      let done = false;
      const finish = (watched: boolean): void => {
        if (done) return;
        done = true;
        clearInterval(timer);
        root.classList.remove('is-open');
        setTimeout(() => root.remove(), 200);
        if (!watched && kind === 'rewarded') toast(t('ad.closedEarly'), 'warn');
        resolve(watched);
      };
      const close = button({
        icon: 'close',
        tone: 'danger',
        size: 'sm',
        ariaLabel: t('common.close'),
        className: 'ad-mock__close',
        onClick: () => finish(left <= 0),
      });
      const root = h(
        'div',
        { class: 'ad-mock', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ad.label') } },
        h('div', { class: 'ad-mock__tag', text: t('ad.label') }),
        h('div', {
          class: 'ad-mock__title',
          text: kind === 'rewarded' ? t('ad.label') : t('ad.interstitial'),
        }),
        counter,
        bar,
        close,
      );
      const tick = (): void => {
        counter.textContent = left > 0 ? t('ad.rewardIn', { n: left }) : t('ad.rewardReady');
        if (left <= 0 && kind === 'interstitial') finish(true);
        if (left <= 0 && kind === 'rewarded') setTimeout(() => finish(true), 350);
        left--;
      };
      const timer = setInterval(tick, 1000);
      this.host.appendChild(root);
      (root.querySelector('.ad-mock__fill') as HTMLElement).style.animationDuration = `${seconds}s`;
      tick();
      void nextFrame().then(() => root.classList.add('is-open'));
    });
  }
}

const PRODUCT_NAME: Readonly<Record<Product['id'], MessageKey>> = {
  removeAds: 'product.removeAds',
  starterPack: 'product.starterPack',
  packAnatolia: 'product.packAnatolia',
  packModern: 'product.packModern',
};

export const productName = (id: Product['id']): string => t(PRODUCT_NAME[id]);
export const productDescription = (id: Product['id']): string => t(`${PRODUCT_NAME[id]}.desc` as MessageKey);

/** Confirmation dialog for the mock store; says plainly that no money changes hands. */
export class MockPurchaseConfirmer implements PurchaseConfirmer {
  confirm(product: Product): Promise<boolean> {
    return new Promise((resolve) => {
      let answered = false;
      const answer = (ok: boolean): void => {
        if (answered) return;
        answered = true;
        resolve(ok);
        void panel.close();
      };
      const panel = openPanel({
        title: t('shop.confirmTitle'),
        body: h('p', {
          text: t('shop.confirmBody', { name: productName(product.id), price: product.price }),
        }),
        actions: [
          button({ label: t('common.cancel'), tone: 'secondary', onClick: () => answer(false) }),
          button({ label: t('shop.buy'), tone: 'gold', onClick: () => answer(true) }),
        ],
        onClose: () => answer(false),
      });
    });
  }
}
