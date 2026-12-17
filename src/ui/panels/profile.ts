import type { AppServices } from '../../app/types';
import { t } from '../../i18n';
import { cleanName, NAME_MAX, playerStats } from '../../meta/profile';
import type { LeaderboardRow } from '../../services/leaderboard';
import type { PanelHandle } from '../components';
import { button, icon, openPanel, toast } from '../components';
import { h } from '../dom';

/** Players shown on the board. */
const BOARD_SIZE = 50;

function nameField(app: AppServices): HTMLInputElement {
  return h('input', {
    class: 'field__input',
    attrs: {
      type: 'text',
      maxlength: String(NAME_MAX),
      autocomplete: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      value: app.save.data.workshop.playerName,
      placeholder: t('profile.namePlaceholder'),
      'aria-label': t('profile.name'),
    },
  });
}

/** Saves a cleaned name; false (and a warning) when nothing usable was typed. */
function saveName(app: AppServices, raw: string): boolean {
  const name = cleanName(raw);
  if (!name) {
    toast(t('profile.nameInvalid'), 'warn');
    return false;
  }
  app.save.update((d) => (d.workshop.playerName = name));
  void app.save.flush();
  app.syncLeaderboard();
  return true;
}

function statTile(label: string, value: string): HTMLElement {
  return h('div', { class: 'record' }, h('span', { text: label }), h('strong', { text: value }));
}

/** The player's card: name (shown on the leaderboard), totals and place. */
export function openProfile(app: AppServices, onChange: () => void): PanelHandle {
  const stats = playerStats(app.save.data);
  const field = nameField(app);
  const rank = h('strong', { text: '-' });
  if (app.leaderboard.online) {
    void app.leaderboard.rankOf(stats.score).then((r) => {
      if (r !== null) rank.textContent = `#${r}`;
    });
  }
  const panel = openPanel({
    title: t('profile.title'),
    body: [
      h(
        'div',
        { class: 'profile__head' },
        h('span', { class: 'profile__avatar' }, icon('profile')),
        h(
          'label',
          { class: 'field profile__field' },
          h('span', { class: 'field__label', text: t('profile.name') }),
          field,
        ),
      ),
      h(
        'div',
        { class: 'records records--profile' },
        statTile(t('profile.score'), stats.score.toLocaleString()),
        h('div', { class: 'record' }, h('span', { text: t('profile.rank') }), rank),
        statTile(t('profile.stars'), String(stats.stars)),
        statTile(t('profile.levels'), String(stats.levels)),
      ),
      h('p', { class: 'panel__note', text: t('profile.note') }),
    ],
    actions: [
      button({
        label: t('profile.save'),
        icon: 'check',
        tone: 'primary',
        onClick: () => {
          if (!saveName(app, field.value)) return;
          toast(t('profile.saved'), 'good');
          onChange();
          void panel.close();
        },
      }),
      button({
        label: t('board.title'),
        icon: 'trophy',
        tone: 'gold',
        onClick: () => {
          if (field.value.trim() && !saveName(app, field.value)) return;
          onChange();
          void panel.close().then(() => openLeaderboard(app, onChange));
        },
      }),
    ],
    className: 'panel--profile',
  });
  return panel;
}

function boardRow(row: LeaderboardRow, place: number | null, me: boolean): HTMLElement {
  const medal = place !== null && place <= 3 ? ` board__row--top${place}` : '';
  return h(
    'li',
    { class: `board__row${medal}${me ? ' is-me' : ''}` },
    h('span', { class: 'board__rank', text: place === null ? '-' : String(place) }),
    h('span', { class: 'board__name', text: row.name }),
    h('span', { class: 'board__streak' }, icon('star', 'board__star'), String(row.stars)),
    h('strong', { class: 'board__score', text: row.score.toLocaleString() }),
  );
}

/**
 * The leaderboard: the best players, the player's own row (and place, when they are further
 * down), and a nudge to set a name first. Offline it says so instead of inventing rivals.
 */
export function openLeaderboard(app: AppServices, onChange: () => void): PanelHandle {
  const name = cleanName(app.save.data.workshop.playerName);
  const stats = playerStats(app.save.data);
  const list = h('div', { class: 'board-wrap' });
  const me: LeaderboardRow = {
    playerId: app.leaderboard.playerId ?? 'me',
    name: name || t('profile.you'),
    score: stats.score,
    stars: stats.stars,
    levels: stats.levels,
  };

  if (!app.leaderboard.online) {
    list.append(
      h('p', { class: 'board__empty', text: t('board.soon') }),
      h('ol', { class: 'board' }, boardRow(me, null, true)),
    );
  } else {
    list.append(h('p', { class: 'board__empty', text: t('board.loading') }));
    void (async () => {
      if (name) await app.leaderboard.submit(name, stats);
      const rows = await app.leaderboard.top(BOARD_SIZE);
      if (!rows) {
        list.replaceChildren(h('p', { class: 'board__empty', text: t('board.offline') }));
        return;
      }
      const myId = app.leaderboard.playerId;
      const items = rows.map((r, i) => boardRow(r, i + 1, r.playerId === myId));
      const board = h('ol', { class: 'board', attrs: { 'aria-label': t('board.title') } }, ...items);
      list.replaceChildren(board);
      if (rows.length === 0) list.prepend(h('p', { class: 'board__empty', text: t('board.empty') }));
      if (name && !rows.some((r) => r.playerId === myId)) {
        const place = await app.leaderboard.rankOf(stats.score);
        if (place !== null) list.append(h('ol', { class: 'board board--me' }, boardRow(me, place, true)));
      }
      list.querySelector('.is-me')?.scrollIntoView({ block: 'nearest' });
    })();
  }

  const actions = [
    button({
      label: name ? t('board.editName') : t('board.setName'),
      icon: 'profile',
      tone: name ? 'secondary' : 'primary',
      onClick: () => void panel.close().then(() => openProfile(app, onChange)),
    }),
  ];
  const panel = openPanel({
    title: t('board.title'),
    body: [
      name ? null : h('p', { class: 'board__hint', text: t('board.needName') }),
      list,
      h('p', { class: 'panel__note', text: t('board.note') }),
    ],
    actions,
    className: 'panel--board',
  });
  return panel;
}
