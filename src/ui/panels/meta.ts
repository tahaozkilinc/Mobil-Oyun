import type { AppServices } from '../../app/types';
import type { MessageKey } from '../../i18n';
import { t } from '../../i18n';
import { claimDaily, DAILY_GIFTS, dailyStatus } from '../../meta/daily';
import type { QuestDef } from '../../meta/quests';
import { claimQuest, questById } from '../../meta/quests';
import type { LeaderboardEntry } from '../../meta/save';
import { WORKSHOP_UNLOCK_LEVEL } from '../../meta/workshop';
import type { PanelHandle } from '../components';
import { button, icon, openPanel, toast } from '../components';
import { h } from '../dom';

/** Panels of the meta layer: daily gift, quests and the workshop cards. */

export const questName = (def: QuestDef): string => t(`quest.${def.kind}` as MessageKey, { n: def.target });

export function openDaily(app: AppServices, onChange: () => void): PanelHandle {
  const now = new Date();
  const status = dailyStatus(app.save.data, now);
  const cells = DAILY_GIFTS.map((gift, i) => {
    const state =
      i < status.slot || (!status.available && i === status.slot)
        ? 'is-taken'
        : i === status.slot
          ? 'is-today'
          : '';
    return h(
      'li',
      { class: `daily__cell ${state} ${i === DAILY_GIFTS.length - 1 ? 'daily__cell--big' : ''}` },
      h('span', { class: 'daily__day', text: t('daily.day', { n: i + 1 }) }),
      icon(i === DAILY_GIFTS.length - 1 ? 'gift' : 'coin', 'daily__icon'),
      h('strong', { text: `+${gift.coins}` }),
      gift.hints > 0 ? h('span', { class: 'daily__hint', text: t('daily.hints', { n: gift.hints }) }) : null,
      state === 'is-taken' ? icon('check', 'daily__check') : null,
    );
  });
  const claim = button({
    label: status.available ? t('daily.claim') : t('daily.claimed'),
    icon: status.available ? 'gift' : undefined,
    tone: status.available ? 'primary' : 'secondary',
    size: status.available ? 'lg' : 'md',
    disabled: !status.available,
    onClick: () => {
      const gift = app.save.update((d) => claimDaily(d, new Date()));
      if (!gift) return;
      app.audio.coin();
      app.haptics.play('success');
      toast(t('coins.gained', { n: gift.coins }), 'good');
      onChange();
      void panel.close();
    },
  });
  const panel = openPanel({
    title: t('daily.title'),
    body: [h('ol', { class: 'daily' }, ...cells), h('p', { class: 'panel__note', text: t('daily.note') })],
    actions: [claim],
    className: 'panel--daily',
  });
  return panel;
}

function questRow(
  app: AppServices,
  id: string,
  progress: number,
  claimed: boolean,
  onChange: () => void,
): HTMLElement | null {
  const def = questById(id);
  if (!def) return null;
  const done = progress >= def.target;
  const pct = Math.round((100 * Math.min(progress, def.target)) / def.target);
  const action = claimed
    ? h('span', { class: 'quest__claimed' }, icon('check'), t('quests.claimed'))
    : button({
        label: done ? t('quests.claim') : `+${def.coins}`,
        icon: 'coin',
        tone: done ? 'gold' : 'secondary',
        size: 'sm',
        disabled: !done,
        className: 'quest__btn',
        onClick: () => {
          const coins = app.save.update((d) => claimQuest(d, id));
          if (coins <= 0) return;
          app.audio.coin();
          toast(t('coins.gained', { n: coins }), 'good');
          onChange();
        },
      });
  return h(
    'li',
    { class: `quest ${done ? 'is-done' : ''}` },
    h(
      'div',
      { class: 'quest__main' },
      h('span', { class: 'quest__name', text: questName(def) }),
      h(
        'div',
        {
          class: 'quest__bar',
          attrs: {
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(def.target),
            'aria-valuenow': String(Math.min(progress, def.target)),
            'aria-label': questName(def),
          },
        },
        h('div', { class: 'quest__fill', style: { width: `${pct}%` } }),
        h('span', { class: 'quest__count', text: `${Math.min(progress, def.target)}/${def.target}` }),
      ),
    ),
    action,
  );
}

export function openQuests(app: AppServices, onChange: () => void): PanelHandle {
  const body = h('div', { class: 'quests' });
  const render = (): void => {
    const d = app.save.data;
    body.replaceChildren(
      h('h3', { class: 'quests__head', text: t('quests.daily') }),
      h(
        'ul',
        { class: 'quests__list' },
        ...d.dailyQuests.quests.map((q) => questRow(app, q.id, q.progress, q.claimed, refresh)),
      ),
      h('h3', { class: 'quests__head', text: t('quests.weekly') }),
      h(
        'ul',
        { class: 'quests__list' },
        ...d.weeklyQuests.quests.map((q) => questRow(app, q.id, q.progress, q.claimed, refresh)),
      ),
      h('p', { class: 'panel__note', text: t('quests.note') }),
    );
  };
  const refresh = (): void => {
    render();
    onChange();
  };
  render();
  return openPanel({ title: t('quests.title'), body, className: 'panel--quests' });
}

function leaderboard(entries: readonly LeaderboardEntry[], highlight: LeaderboardEntry | null): HTMLElement {
  if (entries.length === 0) return h('p', { class: 'board__empty', text: t('workshop.empty') });
  return h(
    'ol',
    { class: 'board', attrs: { 'aria-label': t('workshop.board') } },
    ...entries.map((e, i) =>
      h(
        'li',
        { class: `board__row ${e === highlight ? 'is-me' : ''}` },
        h('span', { class: 'board__rank', text: String(i + 1) }),
        h('span', { class: 'board__name', text: e.name }),
        h('span', { class: 'board__streak', text: `x${e.streak}` }),
        h('strong', { class: 'board__score', text: e.score.toLocaleString() }),
      ),
    ),
  );
}

/** Workshop entrance: rules, records, the masters board and a name field. */
export function openWorkshopIntro(app: AppServices, onStart: () => void): PanelHandle {
  const d = app.save.data;
  if (d.unlocked < WORKSHOP_UNLOCK_LEVEL) {
    return openPanel({
      title: t('workshop.title'),
      body: [
        h('div', { class: 'intro-art' }, icon('lock', 'intro-art__icon')),
        h('p', { text: t('workshop.locked', { n: WORKSHOP_UNLOCK_LEVEL }) }),
      ],
      className: 'panel--workshop',
    });
  }
  const name = h('input', {
    class: 'field__input',
    attrs: {
      type: 'text',
      maxlength: '16',
      autocomplete: 'off',
      spellcheck: 'false',
      value: d.workshop.playerName || t('workshop.defaultName'),
      'aria-label': t('workshop.name'),
    },
  });
  const panel = openPanel({
    title: t('workshop.title'),
    body: [
      h('p', { text: t('workshop.intro') }),
      h(
        'div',
        { class: 'records' },
        h(
          'div',
          { class: 'record' },
          h('span', { text: t('workshop.best') }),
          h('strong', { text: d.workshop.bestScore.toLocaleString() }),
        ),
        h(
          'div',
          { class: 'record' },
          h('span', { text: t('workshop.bestStreak') }),
          h('strong', { text: `x${d.workshop.bestStreak}` }),
        ),
      ),
      h('label', { class: 'field' }, h('span', { class: 'field__label', text: t('workshop.name') }), name),
      h('h3', { class: 'quests__head', text: t('workshop.board') }),
      leaderboard(d.workshop.leaderboard, null),
    ],
    actions: [
      button({
        label: t('workshop.start'),
        icon: 'play',
        tone: 'primary',
        size: 'lg',
        onClick: () => {
          const value = name.value.trim().slice(0, 16);
          app.save.update((s) => (s.workshop.playerName = value || t('workshop.defaultName')));
          void panel.close().then(onStart);
        },
      }),
    ],
    className: 'panel--workshop',
  });
  return panel;
}

export interface WorkshopRoomCard {
  readonly round: number;
  readonly stars: 1 | 2 | 3;
  readonly gained: number;
  readonly score: number;
  readonly streak: number;
  readonly coins: number;
  readonly onNext: () => void;
  readonly onFinish: () => void;
}

export function openWorkshopRoom(card: WorkshopRoomCard): PanelHandle {
  const panel = openPanel({
    title: t('workshop.roomDone', { n: card.round }),
    body: [
      h(
        'div',
        {
          class: 'result-stars',
          attrs: { role: 'img', 'aria-label': t('results.starsLabel', { n: card.stars }) },
        },
        ...[0, 1, 2].map((i) =>
          icon('star', `result-star result-star--${i}${i < card.stars ? ' is-on' : ''}`),
        ),
      ),
      h('div', { class: 'workshop__gain', text: t('workshop.gained', { n: card.gained }) }),
      h(
        'div',
        { class: 'records' },
        h(
          'div',
          { class: 'record' },
          h('span', { text: t('workshop.score') }),
          h('strong', { text: card.score.toLocaleString() }),
        ),
        h(
          'div',
          { class: 'record' },
          h('span', { text: t('workshop.streak') }),
          h('strong', { text: `x${card.streak}` }),
        ),
      ),
      h('p', { text: t('workshop.streakKept', { n: card.streak }) }),
      card.coins > 0 ? h('p', { class: 'panel__note', text: t('coins.gained', { n: card.coins }) }) : null,
    ],
    actions: [
      button({
        label: t('workshop.finish'),
        icon: 'home',
        tone: 'warm',
        onClick: () => void panel.close().then(card.onFinish),
      }),
      button({
        label: t('workshop.continue'),
        icon: 'next',
        tone: 'primary',
        size: 'lg',
        onClick: () => void panel.close().then(card.onNext),
      }),
    ],
    dismissible: false,
    className: 'panel--results',
  });
  return panel;
}

export interface WorkshopSummaryCard {
  readonly rooms: number;
  readonly score: number;
  readonly rank: number;
  readonly entries: readonly LeaderboardEntry[];
  readonly mine: LeaderboardEntry | null;
  readonly onAgain: () => void;
  readonly onHome: () => void;
}

export function openWorkshopSummary(card: WorkshopSummaryCard): PanelHandle {
  const panel = openPanel({
    title: t('workshop.ended'),
    body: [
      h('div', {
        class: 'workshop__gain',
        text: t('workshop.summary', { rooms: card.rooms, score: card.score }),
      }),
      h('p', { text: card.rank >= 0 ? t('workshop.rank', { n: card.rank + 1 }) : t('workshop.noRank') }),
      h('h3', { class: 'quests__head', text: t('workshop.board') }),
      leaderboard(card.entries, card.mine),
    ],
    actions: [
      button({
        icon: 'home',
        tone: 'secondary',
        ariaLabel: t('common.back'),
        onClick: () => void panel.close().then(card.onHome),
      }),
      button({
        label: t('workshop.again'),
        icon: 'restart',
        tone: 'primary',
        size: 'lg',
        onClick: () => void panel.close().then(card.onAgain),
      }),
    ],
    dismissible: false,
    className: 'panel--workshop',
  });
  return panel;
}
