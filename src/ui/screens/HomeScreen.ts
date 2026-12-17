import type { AppServices, Screen } from '../../app/types';
import { t } from '../../i18n';
import { houseCopy } from '../../i18n/stories';
import { HOUSE_COUNT, LEVELS_PER_HOUSE } from '../../levels/campaign';
import { MY_HOME_UNLOCK_LEVEL, myHomeOpen } from '../../meta/collection';
import { customerOf } from '../../meta/customers';
import { dailyStatus } from '../../meta/daily';
import { claimableQuests, refreshQuestBoards } from '../../meta/quests';
import { workshopOpen } from '../../meta/workshop';
import { button, icon, openPanel, setBadge } from '../components';
import { h } from '../dom';
import { openDaily, openQuests, openWorkshopIntro } from '../panels/meta';
import { openLeaderboard, openProfile } from '../panels/profile';
import { openSettings } from '../panels/settings';
import { portrait } from '../portraits';

/** Explains when My Home opens, in the same style as the locked workshop. */
function openMyHomeLocked(): void {
  openPanel({
    title: t('myHome.title'),
    body: [
      h('div', { class: 'intro-art' }, icon('lock', 'intro-art__icon')),
      h('p', { text: t('myHome.locked', { n: MY_HOME_UNLOCK_LEVEL }) }),
    ],
    className: 'panel--workshop',
  });
}

/**
 * Home: the map of houses. Each house is a card with its customer and six room stops; the big
 * button continues the campaign, the side buttons lead to the workshop and the player's own home.
 */
export class HomeScreen implements Screen {
  private readonly root: HTMLElement;
  private readonly coinText: HTMLElement;
  private readonly dailyBtn: HTMLButtonElement;
  private readonly questBtn: HTMLButtonElement;
  private readonly unsubscribe: () => void;

  constructor(private readonly app: AppServices) {
    const save = app.save.data;
    app.save.update((d) => refreshQuestBoards(d, new Date(), workshopOpen(d)));
    const next = Math.min(save.unlocked, app.campaign.length - 1);
    const allDone = save.levels[String(app.campaign.length - 1)] !== undefined;

    this.coinText = h('span', { text: String(save.coins) });
    this.dailyBtn = button({
      icon: 'gift',
      tone: 'warm',
      size: 'sm',
      ariaLabel: t('daily.title'),
      onClick: () => openDaily(app, () => this.refreshBadges()),
    });
    this.questBtn = button({
      icon: 'quest',
      tone: 'secondary',
      size: 'sm',
      ariaLabel: t('quests.title'),
      onClick: () => openQuests(app, () => this.refreshBadges()),
    });
    const profile = button({
      icon: 'profile',
      tone: 'secondary',
      size: 'sm',
      ariaLabel: t('profile.title'),
      onClick: () => openProfile(app, () => this.refreshBadges()),
    });
    const board = button({
      icon: 'trophy',
      tone: 'gold',
      size: 'sm',
      ariaLabel: t('board.title'),
      onClick: () => openLeaderboard(app, () => this.refreshBadges()),
    });
    const settings = button({
      icon: 'settings',
      tone: 'secondary',
      size: 'sm',
      ariaLabel: t('common.settings'),
      onClick: () => openSettings(app, () => this.refresh()),
    });

    const map = h('div', { class: 'map', attrs: { role: 'list', 'aria-label': t('app.title') } });
    const currentHouse = Math.floor(next / LEVELS_PER_HOUSE);
    let currentCard: HTMLElement | null = null;
    for (
      let house = 0;
      house < Math.min(HOUSE_COUNT, Math.ceil(app.campaign.length / LEVELS_PER_HOUSE));
      house++
    ) {
      const card = this.houseCard(house, next);
      if (house === currentHouse) currentCard = card;
      map.appendChild(card);
    }

    const workshopLocked = !workshopOpen(save);
    const workshop = button({
      label: t('home.workshop'),
      icon: 'workshop',
      tone: 'warm',
      className: workshopLocked ? 'home__side is-locked' : 'home__side',
      ariaLabel: workshopLocked ? `${t('home.workshop')} (${t('common.locked')})` : undefined,
      onClick: () => openWorkshopIntro(app, () => app.nav.workshop()),
    });
    if (workshopLocked) workshop.appendChild(h('span', { class: 'home__lock' }, icon('lock')));
    const myHomeLocked = !myHomeOpen(save);
    const myHome = button({
      label: t('home.myHome'),
      icon: 'myHome',
      tone: 'secondary',
      className: myHomeLocked ? 'home__side is-locked' : 'home__side',
      ariaLabel: myHomeLocked ? `${t('home.myHome')} (${t('common.locked')})` : undefined,
      onClick: () => (myHomeOpen(app.save.data) ? app.nav.myHome() : openMyHomeLocked()),
    });
    if (myHomeLocked) myHome.appendChild(h('span', { class: 'home__lock' }, icon('lock')));
    const play = allDone
      ? button({
          label: t('home.workshop'),
          icon: 'workshop',
          tone: 'primary',
          size: 'lg',
          className: 'home__playbtn',
          onClick: () => openWorkshopIntro(app, () => app.nav.workshop()),
        })
      : button({
          label: t('home.continue', { n: next + 1 }),
          icon: 'play',
          tone: 'primary',
          size: 'lg',
          className: 'home__playbtn',
          onClick: () => app.nav.campaign(next),
        });

    this.root = h(
      'div',
      { class: 'screen screen--home' },
      h(
        'header',
        { class: 'home__top' },
        profile,
        h(
          'div',
          { class: 'coin-chip', attrs: { 'aria-label': t('common.coins', { n: save.coins }) } },
          icon('coin', 'coin-chip__icon'),
          this.coinText,
        ),
        h('div', { class: 'home__buttons' }, board, this.dailyBtn, this.questBtn, settings),
      ),
      h('h1', { class: 'logo logo--small', text: t('app.title') }),
      map,
      allDone ? h('p', { class: 'home__note', text: t('home.allDone') }) : null,
      h('footer', { class: 'home__bar' }, workshop, play, myHome),
    );
    app.ui.appendChild(this.root);
    app.view.setFramePoints([]);
    app.view.setIdle(true);
    this.refreshBadges();
    this.unsubscribe = app.save.onChange((d) => {
      this.coinText.textContent = String(d.coins);
    });
    if (currentCard) {
      const target = currentCard;
      // Cards off screen skip rendering and only have an estimated height, so the first jump can
      // land a little off; a second one, once the cards around the target are real, settles it.
      requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'center' });
        requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
      });
    }
  }

  private houseCard(house: number, next: number): HTMLElement {
    const app = this.app;
    const save = app.save.data;
    const first = house * LEVELS_PER_HOUSE;
    const copy = houseCopy(house);
    const locked = first > next;
    let stars = 0;
    let done = 0;
    const nodes: HTMLElement[] = [];
    for (let i = 0; i < LEVELS_PER_HOUSE; i++) {
      const index = first + i;
      if (index >= app.campaign.length) break;
      const record = save.levels[String(index)];
      if (record) {
        stars += record.stars;
        done++;
      }
      const room = t(`room.${app.campaign.roomKind(index)}`);
      const isNext = index === next && !record;
      const open = index <= next;
      const label = record
        ? t('home.roomLabel', { n: index + 1, room, stars: record.stars })
        : isNext
          ? t('home.roomOpen', { n: index + 1, room })
          : t('home.roomLocked', { n: index + 1 });
      const node = h(
        'button',
        {
          class: `room-node${record ? ' is-done' : ''}${isNext ? ' is-next' : ''}${open ? '' : ' is-locked'}`,
          attrs: { type: 'button', 'aria-label': label, ...(open ? {} : { 'aria-disabled': 'true' }) },
          on: { click: () => open && app.nav.campaign(index) },
        },
        open
          ? h('span', { class: 'room-node__num', text: String(index + 1) })
          : icon('lock', 'room-node__lock'),
      );
      // Stars sit under the node (not on it), with an empty row kept for unplayed rooms so the
      // nodes of a house stay on one line.
      const earned = record?.stars ?? 0;
      const starRow = h(
        'span',
        { class: `room-node__stars${record ? '' : ' is-empty'}`, attrs: { 'aria-hidden': 'true' } },
        ...[0, 1, 2].map((s) => icon('star', `room-node__star${s < earned ? ' is-on' : ''}`)),
      );
      nodes.push(h('li', { class: 'house-card__stop' }, node, starRow));
    }
    const finished = done === LEVELS_PER_HOUSE;
    const face = portrait(
      customerOf(house),
      finished ? 'delighted' : locked ? 'neutral' : 'happy',
      64,
      copy.customer,
    );
    return h(
      'section',
      {
        class: `house-card${locked ? ' is-locked' : ''}${finished ? ' is-done' : ''}`,
        attrs: { role: 'listitem', 'aria-label': `${t('home.house', { n: house + 1 })}: ${copy.title}` },
      },
      h(
        'div',
        { class: 'house-card__head' },
        h('div', { class: 'house-card__face' }, face),
        h(
          'div',
          { class: 'house-card__text' },
          h('span', { class: 'house-card__num', text: t('home.house', { n: house + 1 }) }),
          h('h2', { class: 'house-card__title', text: copy.title }),
          h('span', { class: 'house-card__customer', text: locked ? t('home.locked') : copy.customer }),
        ),
        h(
          'div',
          {
            class: 'house-card__score',
            attrs: { 'aria-label': t('home.houseStars', { n: stars, max: LEVELS_PER_HOUSE * 3 }) },
          },
          icon('star', 'house-card__star'),
          h('span', { text: `${stars}/${LEVELS_PER_HOUSE * 3}` }),
        ),
      ),
      h('ol', { class: 'house-card__stops' }, ...nodes),
    );
  }

  private refreshBadges(): void {
    const d = this.app.save.data;
    setBadge(this.dailyBtn, dailyStatus(d, new Date()).available ? '!' : null);
    const quests = claimableQuests(d);
    setBadge(this.questBtn, quests > 0 ? String(quests) : null);
    this.coinText.textContent = String(d.coins);
  }

  private refresh(): void {
    this.app.nav.home();
  }

  dispose(): void {
    this.unsubscribe();
    this.app.view.setIdle(false);
    this.root.remove();
  }
}
