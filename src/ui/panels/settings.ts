import type { AppServices } from '../../app/types';
import type { LocalePreference } from '../../i18n';
import { setLocale, t } from '../../i18n';
import type { AssistLevel } from '../../meta/save';
import { productName } from '../presenters';
import { button, openPanel, segmented, toast, toggleRow } from '../components';
import { h } from '../dom';

export const APP_VERSION = '0.9.0';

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
        app.save.update((d) => (d.purchases.removeAds = true));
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
          if (ids.includes('removeAds')) d.purchases.removeAds = true;
          for (const id of ids) if (!d.purchases.packs.includes(id)) d.purchases.packs.push(id);
        });
        app.ads.setAdsRemoved(app.save.data.purchases.removeAds);
        toast(t('shop.restored', { n: ids.length }), 'good');
      });
    },
  });
  const reset = button({
    label: t('settings.resetProgress'),
    tone: 'danger',
    size: 'sm',
    onClick: () => {
      if (!window.confirm(t('settings.resetConfirm'))) return;
      void app.save.reset().then(() => {
        void panel.close();
        app.nav.home();
      });
    },
  });
  const body = h(
    'div',
    { class: 'settings' },
    toggleRow(t('settings.sound'), 'sound', s.sound, (v) => set((d) => (d.sound = v))),
    toggleRow(t('settings.music'), 'music', s.music, (v) => set((d) => (d.music = v))),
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
    h('div', { class: 'settings__buttons' }, removeAds, restore),
    h(
      'div',
      { class: 'settings__footer' },
      h('span', { text: t('settings.version', { v: APP_VERSION }) }),
      reset,
    ),
  );
  const panel = openPanel({ title: t('settings.title'), body, className: 'panel--settings' });
}
