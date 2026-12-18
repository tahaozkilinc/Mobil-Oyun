import * as THREE from 'three';
import { uiScale } from '../scale';
import type { AppServices, Screen } from '../../app/types';
import { t } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { campaignLevel } from '../../levels/catalog';
import type { LevelDef } from '../../levels/types';
import type { HomeRoom } from '../../meta/collection';
import {
  buyPattern,
  grantProduct,
  HOME_ROOMS,
  homePattern,
  ownedCount,
  ownsPattern,
  PACK_PRODUCT,
} from '../../meta/collection';
import type { PatternId } from '../../meta/patterns';
import { PATTERNS, patternById } from '../../meta/patterns';
import { patternPreview } from '../../render/patterns';
import { RoomView } from '../../render/roomView';
import { productName } from '../presenters';
import { PRODUCTS } from '../../services/purchases';
import { button, horizontalScroller, icon, segmented, toast } from '../components';
import { h } from '../dom';

const STAGE = { center: new THREE.Vector3(0, 0, 0), width: 6.8, depth: 5.8, maxScale: 1.9 };
/** Gaps the camera keeps from the tabs above and the pattern panel below, in layout px. */
const TOP_GAP = 10;
const BOTTOM_GAP = 22;

/** A campaign room with every gap filled in, so the player sees a finished floor in their pattern. */
function finishedRoom(level: LevelDef): LevelDef {
  return {
    ...level,
    tiles: [...level.tiles, ...level.slots.map((s) => ({ shape: s.shape, cellOrigin: s.cellOrigin }))],
    slots: [],
  };
}

/**
 * The player's own home: four rooms they tile with patterns from their collection. Any pattern can
 * be previewed on the floor before buying it with coins.
 */
export class MyHomeScreen implements Screen {
  private readonly root: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly panelEl: HTMLElement;
  private readonly cards = new Map<PatternId, HTMLElement>();
  private readonly coinText: HTMLElement;
  private readonly countText: HTMLElement;
  private readonly actions: HTMLElement;
  private roomView: RoomView | null = null;
  private room: HomeRoom = HOME_ROOMS[0];
  private level: LevelDef | null = null;
  private preview: PatternId;
  private disposed = false;
  private loadToken = 0;

  constructor(private readonly app: AppServices) {
    const save = app.save.data;
    this.preview = homePattern(save, this.room.kind);
    this.coinText = h('span', { text: String(save.coins) });
    this.countText = h('span', { class: 'myhome__count' });
    this.actions = h('div', { class: 'myhome__actions' });

    const tabs = segmented(
      t('myHome.title'),
      HOME_ROOMS.map((r) => ({ value: r.kind, label: t(`room.${r.kind}` as MessageKey) })),
      this.room.kind,
      (kind) => {
        const next = HOME_ROOMS.find((r) => r.kind === kind);
        if (next) void this.showRoom(next);
      },
    );
    const strip = h('ul', { class: 'patterns', attrs: { 'aria-label': t('myHome.title') } });
    for (const def of PATTERNS) {
      const card = h(
        'button',
        {
          class: 'pattern-card',
          attrs: { type: 'button', 'aria-label': t(`pattern.${def.id}` as MessageKey) },
          on: { click: () => this.select(def.id) },
        },
        h('img', {
          class: 'pattern-card__img',
          attrs: { src: patternPreview(def.id, 120), alt: '', draggable: 'false' },
        }),
        h('span', { class: 'pattern-card__name', text: t(`pattern.${def.id}` as MessageKey) }),
        h('span', { class: 'pattern-card__tag' }),
      );
      this.cards.set(def.id, card);
      strip.appendChild(h('li', {}, card));
    }

    this.tabsEl = h('div', { class: 'myhome__tabs' }, tabs);
    this.panelEl = h('div', { class: 'myhome__panel' }, this.actions, horizontalScroller(strip));
    this.root = h(
      'div',
      { class: 'screen screen--myhome' },
      h(
        'header',
        { class: 'hud' },
        button({
          icon: 'home',
          tone: 'secondary',
          size: 'sm',
          ariaLabel: t('common.back'),
          onClick: () => app.nav.home(),
        }),
        h(
          'div',
          { class: 'hud__title' },
          h('div', { class: 'hud__name', text: t('myHome.title') }),
          this.countText,
        ),
        h('div', { class: 'coin-chip' }, icon('coin', 'coin-chip__icon'), this.coinText),
      ),
      this.tabsEl,
      this.panelEl,
    );
    app.ui.appendChild(this.root);
    app.view.sway = 0;
    this.applyMargins();
    this.refreshCards();
    void this.showRoom(this.room);
  }

  private async showRoom(room: HomeRoom): Promise<void> {
    this.room = room;
    this.preview = homePattern(this.app.save.data, room.kind);
    const token = ++this.loadToken;
    const level = await campaignLevel(room.level);
    if (this.disposed || token !== this.loadToken) return;
    this.level = finishedRoom(level);
    this.rebuild();
    this.refreshCards();
  }

  private rebuild(): void {
    if (!this.level) return;
    const view = this.app.view;
    if (this.roomView) {
      view.scene.remove(this.roomView.group);
      this.roomView.dispose();
    }
    this.roomView = new RoomView(this.level, this.preview);
    this.roomView.layout({ ...STAGE });
    view.scene.add(this.roomView.group);
    view.setFramePoints(this.roomView.framePoints());
  }

  private select(id: PatternId): void {
    if (id === this.preview) return;
    this.preview = id;
    this.app.audio.pick();
    this.rebuild();
    this.refreshCards();
    const room = this.roomView;
    if (room) {
      const b = room.bounds;
      const c = room.toWorld({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, room.tileTop + 0.05);
      this.app.view.particles.burst({
        at: c,
        count: 18,
        colors: ['#ffffff', '#ffe38f'],
        speed: [0.4, 1.4],
        up: 1,
        life: [0.4, 0.9],
      });
    }
  }

  private apply(): void {
    const id = this.preview;
    this.app.save.update((d) => (d.home[this.room.kind] = id));
    this.app.audio.shine();
    this.app.haptics.play('success');
    toast(t('myHome.applied'), 'good');
    this.refreshCards();
  }

  private buy(): void {
    const id = this.preview;
    const outcome = this.app.save.update((d) => buyPattern(d, id));
    if (outcome === 'poor') {
      const missing = patternById(id).price - this.app.save.data.coins;
      toast(t('myHome.notEnough', { n: missing }), 'warn', 2600);
      this.app.audio.reject();
      return;
    }
    this.app.audio.coin();
    toast(t('myHome.bought'), 'good');
    this.apply();
  }

  private buyPack(): void {
    const product = PACK_PRODUCT[patternById(this.preview).pack];
    if (!product) return;
    void this.app.purchases.purchase(product).then((r) => {
      if (!r.ok || this.disposed) return;
      this.app.save.update((d) => grantProduct(d, product));
      toast(`${productName(product)}: ${t('shop.thanks')}`, 'good');
      this.refreshCards();
    });
  }

  private refreshCards(): void {
    const d = this.app.save.data;
    const inUse = homePattern(d, this.room.kind);
    for (const [id, card] of this.cards) {
      const owned = ownsPattern(d, id);
      card.classList.toggle('is-selected', id === this.preview);
      card.classList.toggle('is-owned', owned);
      card.setAttribute('aria-pressed', String(id === this.preview));
      const tag = card.querySelector('.pattern-card__tag');
      if (tag)
        tag.textContent =
          id === inUse ? t('myHome.inUse') : owned ? '' : t('myHome.buy', { n: patternById(id).price });
    }
    this.coinText.textContent = String(d.coins);
    this.countText.textContent = t('myHome.collection', { n: ownedCount(d), max: PATTERNS.length });

    const id = this.preview;
    const owned = ownsPattern(d, id);
    const buttons: HTMLElement[] = [];
    if (id === inUse) {
      buttons.push(h('p', { class: 'myhome__hint', text: t('myHome.hint') }));
    } else if (owned) {
      buttons.push(
        button({ label: t('myHome.apply'), icon: 'check', tone: 'primary', onClick: () => this.apply() }),
      );
    } else {
      const price = patternById(id).price;
      buttons.push(
        button({
          label: t('myHome.buy', { n: price }),
          icon: 'coin',
          tone: 'gold',
          ariaLabel: t('myHome.buyLabel', { name: t(`pattern.${id}` as MessageKey), n: price }),
          onClick: () => this.buy(),
        }),
      );
      const product = PACK_PRODUCT[patternById(id).pack];
      const listing = product ? PRODUCTS.find((p) => p.id === product) : undefined;
      if (product && listing && this.app.purchases.available) {
        buttons.push(
          button({
            label: t('myHome.packOffer', { name: productName(product), price: listing.price }),
            tone: 'secondary',
            size: 'sm',
            onClick: () => this.buyPack(),
          }),
        );
      }
    }
    this.actions.replaceChildren(...buttons);
  }

  relayout(): void {
    this.applyMargins();
  }

  /** Keeps the room preview between the room tabs and the pattern panel. */
  private applyMargins(): void {
    const stage = this.app.view.canvas.getBoundingClientRect();
    const tabs = this.tabsEl.getBoundingClientRect();
    const panel = this.panelEl.getBoundingClientRect();
    if (stage.height <= 0 || tabs.height <= 0 || panel.height <= 0) return;
    const scale = uiScale();
    this.app.view.setMargins({
      top: Math.max(0, tabs.bottom - stage.top) + TOP_GAP * scale,
      bottom: Math.max(0, stage.bottom - panel.top) + BOTTOM_GAP * scale,
      left: 10,
      right: 10,
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.roomView) {
      this.app.view.scene.remove(this.roomView.group);
      this.roomView.dispose();
    }
    this.root.remove();
  }
}
