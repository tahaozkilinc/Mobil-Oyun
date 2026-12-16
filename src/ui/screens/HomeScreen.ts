import type { AppServices, Screen } from '../../app/types';
import { t } from '../../i18n';
import { button, icon } from '../components';
import { h } from '../dom';
import { openSettings } from '../panels/settings';

/** Start screen: title, the next room to tile and a settings button. */
export class HomeScreen implements Screen {
  private readonly root: HTMLElement;

  constructor(private readonly app: AppServices) {
    const save = app.save.data;
    const next = save.unlocked;
    this.root = h(
      'div',
      { class: 'screen screen--home' },
      h(
        'header',
        { class: 'home__top' },
        h(
          'div',
          { class: 'coin-chip' },
          icon('coin', 'coin-chip__icon'),
          h('span', { text: String(save.coins) }),
        ),
        button({
          icon: 'settings',
          tone: 'secondary',
          size: 'sm',
          ariaLabel: t('common.settings'),
          onClick: () => openSettings(app, () => this.refresh()),
        }),
      ),
      h('h1', { class: 'logo', text: t('app.title') }),
      h(
        'div',
        { class: 'home__play' },
        button({
          label: `${t('common.play')}  ${t('common.level', { n: next + 1 })}`,
          icon: 'play',
          tone: 'primary',
          size: 'lg',
          className: 'home__playbtn',
          onClick: () => app.nav.campaign(next),
        }),
      ),
    );
    app.ui.appendChild(this.root);
    app.view.setFramePoints([]);
  }

  private refresh(): void {
    this.dispose();
    this.app.nav.home();
  }

  dispose(): void {
    this.root.remove();
  }
}
