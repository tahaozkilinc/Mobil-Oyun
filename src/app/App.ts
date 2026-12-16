import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AudioEngine } from '../audio/AudioEngine';
import type { LevelOutcome } from '../game/GameController';
import { setLocale, t } from '../i18n';
import { campaignLevel, campaignSize } from '../levels/catalog';
import type { LevelDef } from '../levels/types';
import { SaveManager } from '../meta/save';
import { SceneView } from '../render/SceneView';
import type { AdService } from '../services/ads';
import { MockAdService } from '../services/ads';
import { MockAnalytics } from '../services/analytics';
import { HapticsService } from '../services/haptics';
import type { PurchaseService } from '../services/purchases';
import { MockPurchaseService } from '../services/purchases';
import { createStore } from '../services/storage';
import { setLiveRegion, setOverlayLayer, setPressFeedback } from '../ui/components';
import { h } from '../ui/dom';
import { openResults } from '../ui/panels/results';
import { MockAdPresenter, MockPurchaseConfirmer } from '../ui/presenters';
import { HomeScreen } from '../ui/screens/HomeScreen';
import { LevelScreen } from '../ui/screens/LevelScreen';
import { applyTokens } from '../ui/tokens';
import type { AppServices, Navigator, Screen } from './types';
import { installTestHook } from './testHook';

/** Coins for replaying an already finished level are scaled down so farming is not worth it. */
const REPLAY_COIN_SHARE = 0.4;

/**
 * Top-level application: owns the renderer, services and save, and switches between screens.
 */
export class App implements AppServices {
  readonly audio = new AudioEngine();
  readonly haptics = new HapticsService();
  readonly analytics = new MockAnalytics(import.meta.env.DEV);
  readonly ads: AdService;
  readonly purchases: PurchaseService;
  readonly view: SceneView;
  readonly ui: HTMLElement;
  readonly nav: Navigator;
  private readonly overlay: HTMLElement;
  private screen: Screen | null = null;
  private levelCount = 0;
  private saveManager: SaveManager | null = null;

  constructor(root: HTMLElement) {
    applyTokens();
    const stage = h('div', { class: 'stage' });
    this.ui = h('div', { class: 'ui-layer' });
    this.overlay = h('div', { class: 'overlay-layer' });
    const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' } });
    root.append(stage, this.ui, this.overlay, live);
    setOverlayLayer(this.overlay);
    setLiveRegion(live);
    setPressFeedback(() => {
      this.audio.unlock();
      this.audio.ui();
      this.haptics.play('select');
    });
    this.view = new SceneView(stage);
    this.ads = new MockAdService(new MockAdPresenter(this.overlay), this.analytics);
    this.purchases = new MockPurchaseService(new MockPurchaseConfirmer(), this.analytics);
    this.nav = {
      home: () => this.showHome(),
      campaign: (index) => void this.playCampaign(index),
      workshop: () => void this.playWorkshop(),
    };
  }

  get save(): SaveManager {
    if (!this.saveManager) throw new Error('save not loaded');
    return this.saveManager;
  }

  async boot(): Promise<void> {
    this.saveManager = await SaveManager.load(createStore());
    this.levelCount = await campaignSize();
    this.applySettings();
    this.ads.setAdsRemoved(this.save.data.purchases.removeAds);
    this.view.start();
    this.installLifecycle();
    installTestHook(this);
    const params = new URLSearchParams(location.search);
    const direct = params.get('level');
    if (direct !== null) await this.playCampaign(Math.max(0, Number(direct) || 0));
    else this.showHome();
  }

  applySettings(): void {
    const s = this.save.data.settings;
    setLocale(s.locale);
    this.audio.setSfx(s.sound);
    this.audio.setMusic(s.music);
    this.haptics.enabled = s.haptics;
    this.view.animator.speed = s.reduceMotion ? 0.35 : 1;
    document.documentElement.classList.toggle('cb', s.colorblind);
    document.documentElement.classList.toggle('reduce-motion', s.reduceMotion);
  }

  get campaignLength(): number {
    return this.levelCount;
  }

  get currentScreen(): Screen | null {
    return this.screen;
  }

  /** Disposes the current screen before building the next, so its modals never outlive it. */
  private setScreen(build: () => Screen): void {
    this.screen?.dispose();
    this.screen = null;
    this.screen = build();
  }

  showHome(): void {
    this.setScreen(() => new HomeScreen(this));
  }

  async playCampaign(index: number): Promise<void> {
    const clamped = Math.max(0, Math.min(index, this.levelCount - 1, this.save.data.unlocked));
    const level = await campaignLevel(clamped);
    this.startLevel(level);
  }

  /** Workshop mode arrives with the meta layer; until then it plays a random unlocked level. */
  async playWorkshop(): Promise<void> {
    const top = Math.max(0, this.save.data.unlocked);
    await this.playCampaign(Math.floor(Math.random() * (top + 1)));
  }

  private startLevel(level: LevelDef): void {
    const room = t(`room.${level.roomKind}`);
    this.setScreen(
      () =>
        new LevelScreen(this, {
          level,
          mode: 'campaign',
          title: `${t('common.level', { n: level.index + 1 })}  ${room}`,
          subtitle: room,
          onOutcome: (outcome) => this.finishCampaignLevel(level, outcome),
          onRestart: () => this.startLevel(level),
          onQuit: () => this.showHome(),
          onSkip: () => this.skipLevel(level),
        }),
    );
  }

  private skipLevel(level: LevelDef): void {
    this.save.update((d) => {
      d.unlocked = Math.max(d.unlocked, Math.min(level.index + 1, this.levelCount - 1));
    });
    void this.playCampaign(level.index + 1);
  }

  private finishCampaignLevel(level: LevelDef, outcome: LevelOutcome): void {
    const r = outcome.result;
    const key = String(level.index);
    const previous = this.save.data.levels[key];
    const firstClear = !previous;
    const coins = firstClear ? r.coins : Math.round(r.coins * REPLAY_COIN_SHARE);
    const newBest = !!previous && r.composite > previous.best + 1e-9;
    this.save.update((d) => {
      d.levels[key] = {
        stars: Math.max(previous?.stars ?? 0, r.stars) as 1 | 2 | 3,
        best: Math.max(previous?.best ?? 0, r.composite),
      };
      d.unlocked = Math.max(d.unlocked, Math.min(level.index + 1, this.levelCount - 1));
      d.coins += coins;
      d.stats.cuts += r.cuts;
      d.stats.perfects += r.perfectCount;
      d.stats.levelsCompleted += 1;
      d.stats.playSeconds += Math.round(outcome.seconds);
    });
    void this.save.flush();
    const hasNext = level.index + 1 < this.levelCount;
    openResults(this, {
      outcome,
      coins,
      slotCount: level.slots.length,
      newBest,
      roomName: t(`room.${level.roomKind}`),
      onNext: hasNext ? () => void this.nextLevel(level.index + 1) : undefined,
      onReplay: () => this.startLevel(level),
      onHome: () => this.showHome(),
      onDouble: async () => {
        const outcomeAd = await this.ads.showRewarded('coinMultiplier');
        if (outcomeAd !== 'rewarded') return 0;
        this.save.update((d) => (d.coins += coins));
        return coins;
      },
    });
  }

  private async nextLevel(index: number): Promise<void> {
    await this.ads.maybeShowInterstitial(this.save.data.stats.levelsCompleted);
    await this.playCampaign(index);
  }

  private installLifecycle(): void {
    const pause = (): void => {
      this.audio.suspend();
      this.view.stop();
      void this.save.flush();
    };
    const resume = (): void => {
      this.audio.resume();
      this.view.start();
    };
    document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
    window.addEventListener('pagehide', () => void this.save.flush());
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('pause', pause);
      void CapApp.addListener('resume', resume);
      void CapApp.addListener('backButton', () => {
        if (this.screen instanceof HomeScreen) void CapApp.exitApp();
        else this.showHome();
      });
    }
  }
}
