import type { AppServices, Screen } from '../../app/types';
import { uiScale } from '../scale';
import { FingerTrace } from '../fingerTrace';
import type { GameContext, HudState, LevelOutcome } from '../../game/GameController';
import { GameController } from '../../game/GameController';
import { ASSIST_PRESETS } from '../../geometry/snap';
import type { MessageKey } from '../../i18n';
import { t } from '../../i18n';
import type { LevelDef, Mechanic, Tiling, ToolId } from '../../levels/types';
import { TOOL_ORDER } from '../../levels/types';
import type { CustomerLook } from '../../meta/customers';
import type { AssistLevel } from '../../meta/save';
import { floorPatternFor } from '../../render/roomStyle';
import type { IconName } from '../icons';
import {
  announce,
  button,
  clientToLocal,
  floatText,
  icon,
  openPanel,
  setBadge,
  toast,
  volumeRows,
} from '../components';
import { clear, h } from '../dom';
import { portrait } from '../portraits';

export interface LevelScreenOptions {
  readonly level: LevelDef;
  readonly mode: 'campaign' | 'workshop';
  readonly title: string;
  readonly subtitle?: string;
  /** The customer and what they say when the level opens. */
  readonly customer?: { readonly look: CustomerLook; readonly name: string; readonly line: string };
  /** Story card shown once per save before the level (the first room of a house). */
  readonly story?: {
    readonly id: string;
    readonly title: string;
    readonly text: string;
    readonly look: CustomerLook;
    readonly name: string;
  };
  /** Pattern override (workshop uses the player's patterns). */
  readonly pattern?: ReturnType<typeof floorPatternFor>;
  /** Called once the finale has played; the caller shows the results panel. */
  readonly onOutcome: (outcome: LevelOutcome, screen: LevelScreen) => void;
  readonly onRestart: () => void;
  readonly onQuit: () => void;
  readonly onSkip?: () => void;
}

const TOOL_ICON: Readonly<Record<ToolId, IconName>> = {
  glassCutter: 'glassCutter',
  wetSaw: 'wetSaw',
  grinder: 'grinder',
  laser: 'laser',
};

const isToolId = (id: string): id is ToolId => (TOOL_ORDER as readonly string[]).includes(id);

const ASSIST_ORDER: readonly AssistLevel[] = ['normal', 'strong', 'off'];
const ASSIST_LABEL: Readonly<Record<AssistLevel, MessageKey>> = {
  strong: 'magnet.strong',
  normal: 'magnet.normal',
  off: 'magnet.off',
};
/** Toolbar helpers the first house explains, one per room (campaign level index to helper). */
const COACH_BY_LEVEL: Readonly<Record<number, Coach>> = { 1: 'magnet', 2: 'hint', 3: 'scrap' };
type Coach = 'magnet' | 'hint' | 'scrap';
/** How long the explained button glows after its card closes (ms). */
const COACH_GLOW_MS = 4000;
/** Wait for the last cut's pieces to settle before offering more cuts (ms). */
const CUTS_WINDOW_DELAY_MS = 1100;

const INTRO_ICON: Readonly<Record<Mechanic | ToolId | Tiling | Coach, IconName>> = {
  magnet: 'magnet',
  hint: 'hint',
  scrap: 'scrap',
  square: 'glassCutter',
  diagonal: 'tileDiagonal',
  octagon: 'tileOctagon',
  cabochon: 'tileRound',
  cutLimit: 'glassCutter',
  pattern: 'palette',
  thickness: 'workshop',
  broken: 'scrap',
  glass: 'eye',
  cat: 'cat',
  glassCutter: 'glassCutter',
  wetSaw: 'wetSaw',
  grinder: 'grinder',
  laser: 'laser',
};
/** Gap the camera keeps above the toolbar (bench info strip included), in layout px. */
const BOTTOM_GAP = 10;
/** Coins a hint costs once the free one and the stock are used up (store builds have no ads). */
const HINT_COIN_PRICE = 40;
/** Gap the camera keeps below the HUD, in layout px (room for the progress toasts). */
const TOP_GAP = 56;
/** How long the customer's line stays: a base plus reading time, within these bounds (ms). */
const BUBBLE_BASE_MS = 2200;
const BUBBLE_MS_PER_CHAR = 45;
const BUBBLE_MIN_MS = 3500;
const BUBBLE_MAX_MS = 7000;

/**
 * One level on screen: the HUD, the toolbar, tutorial cards and the pause and out-of-material
 * panels around a GameController.
 */
export class LevelScreen implements Screen {
  readonly game: GameController;
  private readonly root: HTMLElement;
  private bubbleEl: HTMLElement | null = null;
  private readonly hudEl: HTMLElement;
  private readonly toolbarEl: HTMLElement;
  private readonly progressFill: HTMLElement;
  private readonly progressText: HTMLElement;
  private readonly cutsChip: HTMLElement;
  private readonly queueChip: HTMLElement;
  private readonly comboChip: HTMLElement;
  private readonly cutLabel: HTMLElement;
  private readonly trace = new FingerTrace(() => this.root);
  private readonly toolButtons = new Map<ToolId, HTMLButtonElement>();
  private readonly scrapBtn: HTMLButtonElement;
  private readonly hintBtn: HTMLButtonElement;
  /** Every level gives one hint for free. */
  /** Slab the "+2 cuts" window was already shown for, so it pops up once per slab. */
  private cutsOfferedFor: string | null = null;
  private cutsOfferTimer = 0;
  private readonly magnetBtn: HTMLButtonElement;
  private readonly startTime = Date.now();
  private disposed = false;

  constructor(
    private readonly app: AppServices,
    readonly options: LevelScreenOptions,
  ) {
    const save = app.save.data;
    const level = options.level;
    this.progressFill = h('div', { class: 'progress__fill' });
    this.progressText = h('span', { class: 'progress__text' });
    this.cutsChip = h('div', { class: 'chip chip--cuts is-hidden', attrs: { role: 'status' } });
    this.queueChip = h('div', { class: 'chip chip--queue is-hidden' });
    this.comboChip = h('div', { class: 'chip chip--combo is-hidden', attrs: { 'aria-hidden': 'true' } });
    this.cutLabel = h('div', { class: 'cut-label', attrs: { 'aria-hidden': 'true' } });

    const pause = button({
      icon: 'pause',
      tone: 'secondary',
      size: 'sm',
      ariaLabel: t('hud.menu'),
      onClick: () => this.openPause(),
    });
    const hud = h(
      'header',
      { class: 'hud' },
      pause,
      h(
        'div',
        { class: 'hud__title' },
        h('div', { class: 'hud__name', text: options.title }),
        h(
          'div',
          {
            class: 'progress',
            attrs: { role: 'progressbar', 'aria-label': options.subtitle ?? options.title },
          },
          this.progressFill,
          this.progressText,
        ),
      ),
      h(
        'div',
        { class: 'coin-chip', attrs: { 'aria-label': t('common.coins', { n: save.coins }) } },
        icon('coin', 'coin-chip__icon'),
        h('span', { text: String(save.coins) }),
      ),
    );

    const tools = level.tools.length > 0 ? level.tools : (['glassCutter'] as const);
    const toolGroup = h('div', {
      class: 'toolbar__tools',
      attrs: { role: 'radiogroup', 'aria-label': t('hud.tools') },
      style: { flexGrow: String(tools.length) },
    });
    for (const tool of tools) {
      const b = button({
        icon: TOOL_ICON[tool],
        tone: 'secondary',
        ariaLabel: `${t(`tool.${tool}`)}: ${t(`tool.${tool}.how`)}`,
        className: 'tool',
        onClick: () => this.selectTool(tool),
      });
      b.setAttribute('role', 'radio');
      b.appendChild(h('span', { class: 'tool__caption', text: t(`tool.${tool}`) }));
      this.toolButtons.set(tool, b);
      toolGroup.appendChild(b);
    }
    this.hintBtn = this.actionButton('hint', t('action.hint'), 'gold', () => void this.useHint());
    this.scrapBtn = this.actionButton(
      'scrap',
      t('action.scrap'),
      'danger',
      () => void this.game.scrapActive(),
    );
    this.magnetBtn = this.actionButton('magnet', t('action.magnet'), 'secondary', () => this.cycleAssist());

    const toolbar = h(
      'footer',
      { class: tools.length >= 3 ? 'toolbar toolbar--dense' : 'toolbar' },
      h('div', { class: 'benchbar' }, this.cutsChip, this.comboChip, this.queueChip),
      h(
        'div',
        { class: 'toolbar__row' },
        toolGroup,
        h('div', { class: 'toolbar__actions' }, this.magnetBtn, this.scrapBtn, this.hintBtn),
      ),
    );

    const customer = options.customer;
    const bubble = customer
      ? h(
          'div',
          { class: 'bubble' },
          portrait(customer.look, 'happy', 44),
          h('p', { class: 'bubble__text' }, h('strong', { text: customer.name }), ' ', customer.line),
        )
      : null;
    this.root = h(
      'div',
      { class: 'screen screen--level' },
      this.trace.el,
      hud,
      bubble,
      toolbar,
      this.cutLabel,
    );
    app.ui.appendChild(this.root);
    this.bubbleEl = bubble;

    app.view.canvas.setAttribute('aria-label', t('a11y.canvas'));
    app.view.canvas.setAttribute('role', 'img');
    this.hudEl = hud;
    this.toolbarEl = toolbar;
    this.applyMargins();

    const context: GameContext = {
      view: app.view,
      audio: app.audio,
      haptics: app.haptics,
      reduceMotion: save.settings.reduceMotion,
      overlay: {
        toast: (text, tone) => toast(text, tone),
        float: (x, y, text, tone) => floatText(x, y, text, tone),
        label: (text, x, y) => this.showLabel(text, x, y),
        trace: (phase, x, y) => this.trace.update(phase, x, y),
        announce,
      },
      onHud: (state) => this.updateHud(state),
      onComplete: (outcome) => this.complete(outcome),
      onOutOfMaterial: () => this.openOutOfMaterial(),
    };
    this.game = new GameController(
      context,
      level,
      options.pattern ?? floorPatternFor(level),
      ASSIST_PRESETS[save.settings.assist],
    );
    this.selectTool(this.game.tool, true);
    this.updateMagnet();
    this.updateHintBadge();
    app.analytics.track({ name: 'level_start', level: level.index, mode: options.mode });
    void this.begin();
  }

  private async begin(): Promise<void> {
    await this.showStory();
    if (this.disposed) return;
    await this.showIntro();
    if (this.disposed) return;
    this.showBubble();
    await this.game.start();
  }

  /** The customer's line appears as the room opens and leaves once there was time to read it. */
  private showBubble(): void {
    const bubble = this.bubbleEl;
    if (!bubble) return;
    bubble.classList.add('is-shown');
    const ms = Math.min(
      BUBBLE_MAX_MS,
      Math.max(BUBBLE_MIN_MS, BUBBLE_BASE_MS + bubble.textContent.length * BUBBLE_MS_PER_CHAR),
    );
    setTimeout(() => {
      bubble.classList.add('is-gone');
      setTimeout(() => bubble.remove(), 600);
    }, ms);
  }

  relayout(): void {
    this.applyMargins();
  }

  /** Keeps the room and the bench between the HUD and the toolbar, wherever they really are. */
  private applyMargins(): void {
    const stage = this.app.view.canvas.getBoundingClientRect();
    const hud = this.hudEl.getBoundingClientRect();
    const bar = this.toolbarEl.getBoundingClientRect();
    if (stage.height <= 0 || hud.height <= 0 || bar.height <= 0) return;
    const scale = uiScale();
    this.app.view.setMargins({
      top: Math.max(0, hud.bottom - stage.top) + TOP_GAP * scale,
      bottom: Math.max(0, stage.bottom - bar.top) + BOTTOM_GAP * scale,
      left: 6,
      right: 6,
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearTimeout(this.cutsOfferTimer);
    this.game.dispose();
    this.root.remove();
    document.querySelectorAll('.modal').forEach((m) => m.remove());
  }

  /** Seconds since the level opened (for analytics and quests). */
  get elapsed(): number {
    return Math.round((Date.now() - this.startTime) / 1000);
  }

  private actionButton(
    name: IconName,
    caption: string,
    tone: 'gold' | 'danger' | 'secondary',
    onClick: () => void,
  ): HTMLButtonElement {
    const b = button({ icon: name, tone, ariaLabel: caption, className: 'tool', onClick });
    b.title = caption;
    b.appendChild(h('span', { class: 'tool__caption', text: caption }));
    return b;
  }

  private selectTool(tool: ToolId, silent = false): void {
    this.game.setTool(tool);
    for (const [id, b] of this.toolButtons) {
      const on = id === tool;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    }
    if (!silent && this.toolButtons.size > 1) toast(t(`tool.${tool}.how`));
  }

  private cycleAssist(): void {
    const current = this.app.save.data.settings.assist;
    const next = ASSIST_ORDER[(ASSIST_ORDER.indexOf(current) + 1) % ASSIST_ORDER.length];
    this.app.save.update((d) => (d.settings.assist = next));
    this.game.setAssist(ASSIST_PRESETS[next]);
    this.updateMagnet();
    toast(`${t('action.magnet')}: ${t(ASSIST_LABEL[next])}`);
  }

  private updateMagnet(): void {
    const level = this.app.save.data.settings.assist;
    setBadge(this.magnetBtn, t(ASSIST_LABEL[level]).slice(0, 1));
    this.magnetBtn.classList.toggle('is-dim', level === 'off');
  }

  private updateHintBadge(): void {
    const n = this.app.save.data.hints;
    setBadge(this.hintBtn, n > 0 ? String(n) : this.app.ads.available ? '+' : String(HINT_COIN_PRICE));
  }

  /**
   * Hints are scarce: they come from the stock (one is earned for every finished house), a
   * rewarded ad where ads exist, or a few coins. A hint already on screen is shown again for free.
   */
  private async useHint(): Promise<void> {
    if (this.game.isBusy) return;
    if (!this.game.hintActive) {
      if (this.app.save.data.hints > 0) {
        this.app.save.update((d) => (d.hints -= 1));
      } else if (this.app.ads.available) {
        const outcome = await this.app.ads.showRewarded('hint');
        if (outcome !== 'rewarded') return;
      } else if (this.app.save.data.coins >= HINT_COIN_PRICE) {
        this.app.save.update((d) => (d.coins -= HINT_COIN_PRICE));
        toast(t('hint.bought', { n: HINT_COIN_PRICE }));
      } else {
        toast(t('hint.poor', { n: HINT_COIN_PRICE }), 'warn');
        return;
      }
      this.app.analytics.track({ name: 'hint_used', level: this.options.level.index });
    }
    this.updateHintBadge();
    await this.game.hint();
  }

  private updateHud(s: HudState): void {
    this.progressFill.style.width = `${(100 * s.filled) / Math.max(1, s.total)}%`;
    this.progressText.textContent = t('hud.progress', { done: s.filled, total: s.total });
    this.progressFill.parentElement?.setAttribute('aria-valuenow', String(s.filled));
    this.progressFill.parentElement?.setAttribute('aria-valuemax', String(s.total));
    if (s.cutsLeft === null || s.activeIsGlass) {
      this.cutsChip.textContent = s.activeIsGlass ? t('reject.glass') : '';
      this.cutsChip.classList.toggle('is-hidden', !s.activeIsGlass);
      this.cutsChip.classList.toggle('chip--glass', s.activeIsGlass);
    } else {
      clear(this.cutsChip);
      this.cutsChip.classList.remove('is-hidden', 'chip--glass');
      this.cutsChip.append(
        icon(TOOL_ICON[this.game.tool], 'chip__icon'),
        t('hud.cutsLeft', { n: s.cutsLeft }),
      );
      this.cutsChip.setAttribute('aria-label', t('hud.cutsLeftLabel', { n: s.cutsLeft }));
      this.cutsChip.classList.toggle('is-low', s.cutsLeft <= 1);
      if (s.cutsLeft === 0) {
        this.offerExtraCuts();
        this.scheduleCutsWindow();
      }
    }
    this.queueChip.textContent = s.queue > 0 ? t('hud.queue', { n: s.queue }) : '';
    this.queueChip.classList.toggle('is-hidden', s.queue === 0);
    this.queueChip.setAttribute('aria-label', t('hud.queueLabel', { n: s.queue }));
    this.comboChip.textContent = s.combo >= 2 ? t('hud.combo', { n: s.combo }) : '';
    this.comboChip.classList.toggle('is-hidden', s.combo < 2);
    this.scrapBtn.disabled = !s.canScrap;
  }

  /** When the active slab has no cuts left, a small optional "+2 cuts" offer appears. */
  private offerExtraCuts(): void {
    if (!this.app.ads.available || this.cutsChip.querySelector('.chip__offer')) return;
    const offer = h('button', {
      class: 'chip__offer',
      text: t('extraCuts.offer'),
      attrs: { type: 'button' },
    });
    offer.addEventListener('click', () => {
      void this.app.ads.showRewarded('extraCuts').then((outcome) => {
        if (outcome === 'rewarded' && this.game.addCutsToActive()) toast(t('extraCuts.got'), 'good');
      });
    });
    this.cutsChip.appendChild(offer);
  }

  /**
   * Out of cuts on a slab that is still in play: once the last cut has settled, a small window
   * offers two more cuts for a short video, once per slab.
   */
  private scheduleCutsWindow(): void {
    if (!this.app.ads.available) return;
    const slab = this.game.activePieceId;
    if (!slab || slab === this.cutsOfferedFor) return;
    window.clearTimeout(this.cutsOfferTimer);
    this.cutsOfferTimer = window.setTimeout(() => {
      if (this.disposed || this.game.isFinished) return;
      if (this.game.isBusy || document.querySelector('.modal')) {
        this.scheduleCutsWindow();
        return;
      }
      const s = this.game.hud;
      if (s.cutsLeft !== 0 || s.activeIsGlass || this.game.activePieceId !== slab) return;
      this.cutsOfferedFor = slab;
      const panel = openPanel({
        title: t('extraCuts.title'),
        body: h('p', { text: t('extraCuts.body') }),
        actions: [
          button({
            label: t('extraCuts.watch'),
            icon: 'ad',
            tone: 'gold',
            onClick: () => {
              void panel.close();
              void this.app.ads.showRewarded('extraCuts').then((outcome) => {
                if (outcome === 'rewarded' && this.game.addCutsToActive()) toast(t('extraCuts.got'), 'good');
              });
            },
          }),
          button({ label: t('extraCuts.no'), tone: 'secondary', onClick: () => void panel.close() }),
        ],
        className: 'panel--menu',
      });
    }, CUTS_WINDOW_DELAY_MS);
  }

  private showLabel(text: string | null, x = 0, y = 0): void {
    if (!text) {
      this.cutLabel.classList.remove('is-on');
      return;
    }
    this.cutLabel.textContent = text;
    const local = clientToLocal(this.root, x, y);
    this.cutLabel.style.transform = `translate(${Math.round(local.x)}px, ${Math.round(local.y)}px) translate(-50%, -50%)`;
    this.cutLabel.classList.add('is-on');
  }

  /** The customer's story card, once per house. */
  private showStory(): Promise<void> {
    const story = this.options.story;
    if (!story || this.app.save.data.seenIntros.includes(story.id)) return Promise.resolve();
    return new Promise((resolve) => {
      const panel = openPanel({
        title: story.title,
        body: [
          h(
            'div',
            { class: 'story' },
            portrait(story.look, 'happy', 104, story.name),
            h('p', { class: 'story__name', text: story.name }),
          ),
          h('p', { class: 'story__text', text: story.text }),
        ],
        actions: [
          button({
            label: t('story.start'),
            icon: 'play',
            tone: 'primary',
            size: 'lg',
            onClick: () => void panel.close(),
          }),
        ],
        dismissible: false,
        className: 'panel--story',
        onClose: () => {
          this.app.save.update((d) => d.seenIntros.push(story.id));
          resolve();
        },
      });
    });
  }

  /** Tutorial card for a level that introduces a mechanic or tool (once per save). */
  private showIntro(): Promise<void> {
    const level = this.options.level;
    const campaign = this.options.mode === 'campaign';
    const coach = campaign && !level.introduces ? (COACH_BY_LEVEL[level.index] ?? null) : null;
    const id = level.index === 0 && campaign ? 'firstCut' : (level.introduces ?? coach);
    if (!id || this.app.save.data.seenIntros.includes(id)) return Promise.resolve();
    const ceremony = isToolId(id) && !this.app.save.data.toolsCelebrated.includes(id);
    return new Promise((resolve) => {
      const iconName = id === 'firstCut' ? 'glassCutter' : INTRO_ICON[id];
      const panel = openPanel({
        title: ceremony ? t('ceremony.title') : t(`intro.${id}.title` as MessageKey),
        body: [
          h(
            'div',
            { class: `intro-art${ceremony ? ' intro-art--ceremony' : ''}` },
            icon(iconName, 'intro-art__icon'),
          ),
          ceremony ? h('p', { class: 'ceremony__tool', text: t(`intro.${id}.title` as MessageKey) }) : null,
          h('p', { text: t(`intro.${id}.body` as MessageKey) }),
        ],
        actions: [
          button({
            label: ceremony ? t('ceremony.got') : t('intro.gotIt'),
            tone: 'primary',
            size: 'lg',
            onClick: () => void panel.close(),
          }),
        ],
        dismissible: false,
        className: ceremony ? 'panel--intro panel--ceremony' : 'panel--intro',
        onClose: () => {
          this.app.save.update((d) => {
            d.seenIntros.push(id);
            if (isToolId(id) && !d.toolsCelebrated.includes(id)) d.toolsCelebrated.push(id);
          });
          this.app.analytics.track({ name: 'tutorial_seen', id });
          if (coach) this.glow(coach);
          resolve();
        },
      });
      if (ceremony) {
        this.app.audio.star(2);
        this.app.haptics.play('success');
      }
    });
  }

  /** Points at the button a tutorial card just explained. */
  private glow(coach: Coach): void {
    const btn = coach === 'magnet' ? this.magnetBtn : coach === 'hint' ? this.hintBtn : this.scrapBtn;
    btn.classList.add('is-coached');
    setTimeout(() => btn.classList.remove('is-coached'), COACH_GLOW_MS);
  }

  private openPause(): void {
    const actions = [
      button({ label: t('pause.resume'), icon: 'play', tone: 'primary', onClick: () => void panel.close() }),
      button({
        label: t('pause.restart'),
        icon: 'restart',
        tone: 'secondary',
        onClick: () => this.restart('restart'),
      }),
      button({ label: t('pause.quit'), icon: 'home', tone: 'warm', onClick: () => this.quit() }),
    ];
    if (this.options.onSkip && this.app.ads.available) {
      actions.push(
        button({
          label: t('pause.skip'),
          icon: 'ad',
          tone: 'gold',
          onClick: () => {
            void panel.close();
            void this.app.ads.showRewarded('skipLevel').then((o) => {
              if (o === 'rewarded') this.options.onSkip?.();
            });
          },
        }),
      );
    }
    const app = this.app;
    const volume = volumeRows(
      app.save.data.settings,
      (patch) => {
        app.save.update((d) => Object.assign(d.settings, patch));
        app.applySettings();
      },
      () => app.audio.place('perfect', 1),
    );
    const panel = openPanel({
      title: t('pause.title'),
      body: h('div', { class: 'settings settings--pause' }, ...volume),
      actions,
      className: 'panel--menu',
    });
  }

  private restart(reason: 'restart' | 'outOfMaterial'): void {
    this.app.analytics.track({ name: 'level_fail', level: this.options.level.index, reason });
    this.options.onRestart();
  }

  private quit(): void {
    if (!this.game.isFinished)
      this.app.analytics.track({ name: 'level_fail', level: this.options.level.index, reason: 'quit' });
    this.options.onQuit();
  }

  private openOutOfMaterial(): void {
    const ads = this.app.ads.available;
    const actions: HTMLButtonElement[] = [];
    if (ads) {
      actions.push(
        button({
          label: t('oom.spare'),
          icon: 'ad',
          tone: 'gold',
          onClick: () => {
            void panel.close();
            void this.app.ads.showRewarded('spareSlab').then((o) => {
              if (o === 'rewarded') void this.game.addSpareSlab();
              else this.openOutOfMaterial();
            });
          },
        }),
      );
    }
    actions.push(
      button({
        label: t('oom.restart'),
        icon: 'restart',
        tone: 'warm',
        onClick: () => this.restart('outOfMaterial'),
      }),
    );
    const panel = openPanel({
      title: t('oom.title'),
      body: h('p', { text: t('oom.body') }),
      actions,
      dismissible: false,
    });
  }

  private complete(outcome: LevelOutcome): void {
    const r = outcome.result;
    this.app.analytics.track({
      name: 'level_complete',
      level: this.options.level.index,
      mode: this.options.mode,
      stars: r.stars,
      cuts: r.cuts,
      duration: Math.round(outcome.seconds),
      perfect: r.perfectCount,
      waste: Math.round(r.waste * 100) / 100,
    });
    this.options.onOutcome(outcome, this);
  }
}
