import type { AppServices } from '../../app/types';
import type { LocalePreference } from '../../i18n';
import { setLocale, t } from '../../i18n';
import { grantProduct } from '../../meta/collection';
import type { AssistLevel } from '../../meta/save';
import { productName } from '../presenters';
import { button, icon, openPanel, segmented, toast, toggleRow, volumeRows } from '../components';
import { h } from '../dom';

export const APP_VERSION = '1.3.1';

/** Settings: sound, music, vibration, motion, colour-blind aid, magnet, language, purchases. */
export function openSettings(app: AppServices, onChanged?: () => void): void {
  const s = app.save.data.settings;
  const set = (mutate: (d: typeof s) => void): void => {
    app.save.update((d) => mutate(d.settings));
    app.applySettings();
    onChanged?.();
  };
  const removeAds = button({
    label: app.save.data.purchases.removeAds ? t('shop.owned') : t('settings.removeAds'),
    icon: 'ad',
    tone: 'gold',
    size: 'sm',
    disabled: app.save.data.purchases.removeAds,
    onClick: () => {
      void app.purchases.purchase('removeAds').then((r) => {
        if (!r.ok) return;
        app.save.update((d) => grantProduct(d, 'removeAds'));
        app.ads.setAdsRemoved(true);
        removeAds.disabled = true;
        toast(`${productName('removeAds')}: ${t('shop.thanks')}`, 'good');
      });
    },
  });
  const restore = button({
    label: t('settings.restorePurchases'),
    tone: 'secondary',
    size: 'sm',
    onClick: () => {
      void app.purchases.restore().then((ids) => {
        app.save.update((d) => {
          for (const id of ids) grantProduct(d, id);
        });
        app.ads.setAdsRemoved(app.save.data.purchases.removeAds);
        toast(t('shop.restored', { n: ids.length }), 'good');
      });
    },
  });
  // A quiet text button: resetting is rare and must never look like the main action.
  const reset = h(
    'button',
    {
      class: 'link-btn link-btn--danger',
      attrs: { type: 'button' },
      on: { click: () => confirmReset(app, () => void panel.close()) },
    },
    icon('scrap'),
    h('span', { text: t('settings.resetProgress') }),
  );
  const body = h(
    'div',
    { class: 'settings' },
    ...volumeRows(
      s,
      (patch) => set((d) => Object.assign(d, patch)),
      () => app.audio.place('perfect', 1),
    ),
    toggleRow(t('settings.haptics'), 'vibrate', s.haptics, (v) => set((d) => (d.haptics = v))),
    toggleRow(t('settings.reduceMotion'), 'motion', s.reduceMotion, (v) => set((d) => (d.reduceMotion = v))),
    toggleRow(t('settings.colorblind'), 'eye', s.colorblind, (v) => set((d) => (d.colorblind = v))),
    segmented<AssistLevel>(
      t('settings.assist'),
      [
        { value: 'strong', label: t('magnet.strong') },
        { value: 'normal', label: t('magnet.normal') },
        { value: 'off', label: t('magnet.off') },
      ],
      s.assist,
      (v) => set((d) => (d.assist = v)),
    ),
    segmented<LocalePreference>(
      t('settings.language'),
      [
        { value: 'auto', label: t('settings.lang.auto') },
        { value: 'tr', label: t('settings.lang.tr') },
        { value: 'en', label: t('settings.lang.en') },
      ],
      s.locale,
      (v) => {
        set((d) => (d.locale = v));
        setLocale(v);
        void panel.close().then(() => openSettings(app, onChanged));
      },
    ),
    app.purchases.available ? h('h3', { class: 'settings__heading', text: t('settings.purchases') }) : null,
    app.purchases.available ? h('div', { class: 'settings__shop' }, removeAds, restore) : null,
    app.ads.hasPrivacyOptions && app.ads.showPrivacyOptions
      ? button({
          label: t('settings.adPrivacy'),
          icon: 'eye',
          tone: 'secondary',
          size: 'sm',
          onClick: () => void app.ads.showPrivacyOptions?.(),
        })
      : null,
    h(
      'div',
      { class: 'settings__footer' },
      h('span', { class: 'settings__version', text: t('settings.version', { v: APP_VERSION }) }),
      reset,
    ),
  );
  const panel = openPanel({ title: t('settings.title'), body, className: 'panel--settings' });
}

/** In-game confirmation (browser dialogs are blocked inside some web views). */
function confirmReset(app: AppServices, closeSettings: () => void): void {
  const yes = button({
    label: t('settings.resetYes'),
    tone: 'danger',
    onClick: () => {
      void confirm.close();
      closeSettings();
      void app.save.reset().then(() => app.nav.home());
    },
  });
  const no = button({ label: t('common.cancel'), tone: 'secondary', onClick: () => void confirm.close() });
  const confirm = openPanel({
    title: t('settings.resetProgress'),
    body: h('p', { class: 'panel__text', text: t('settings.resetConfirm') }),
    actions: [no, yes],
    className: 'panel--confirm',
  });
}
