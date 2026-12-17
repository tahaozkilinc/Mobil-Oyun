import { App as CapApp } from '@capacitor/app';
import { applyUiScale } from '../ui/scale';
import { Capacitor } from '@capacitor/core';
import { AudioEngine } from '../audio/AudioEngine';
import type { LevelOutcome } from '../game/GameController';
import { setLocale, t } from '../i18n';
import { houseOfLevel, LEVELS_PER_HOUSE } from '../levels/campaign';
import { cleanName, playerStats } from '../meta/profile';
import type { LeaderboardService } from '../services/leaderboard';
import { leaderboardFromEnv } from '../services/leaderboard';
import { campaignLevel, campaignRoomKinds, campaignSize } from '../levels/catalog';
import type { LevelDef, RoomKind } from '../levels/types';
import { houseCopy, reactionLine } from '../i18n/stories';
import { homePattern, myHomeOpen } from '../meta/collection';
import { customerOf, expressionForStars } from '../meta/customers';
import { DEFAULT_PATTERN } from '../meta/patterns';
import { recordQuestProgress, refreshQuestBoards } from '../meta/quests';
import type { WorkshopRun } from '../meta/workshop';
import { advanceRun, newRun, WORKSHOP_UNLOCK_LEVEL, workshopOpen, workshopParams } from '../meta/workshop';
import { addLeaderboardEntry, SaveManager } from '../meta/save';
import { SceneView } from '../render/SceneView';
import type { AdService } from '../services/ads';
import { MockAdService, NoAdService } from '../services/ads';
import { AdMobAdService, adMobIdsFromEnv } from '../services/admob';
import { MockAnalytics } from '../services/analytics';
import { HapticsService } from '../services/haptics';
import type { PurchaseService } from '../services/purchases';
import { MockPurchaseService, NoPurchaseService } from '../services/purchases';
import { createStore } from '../services/storage';
import { setLiveRegion, setOverlayLayer, setPressFeedback, toast } from '../ui/components';
import { h } from '../ui/dom';
import { openWorkshopRoom, openWorkshopSummary, questName } from '../ui/panels/meta';
import { openResults } from '../ui/panels/results';
import { portrait } from '../ui/portraits';
import { playSplash, splashWanted } from '../ui/splash';
import { MyHomeScreen } from '../ui/screens/MyHomeScreen';
import { MockAdPresenter, MockPurchaseConfirmer } from '../ui/presenters';
import { HomeScreen } from '../ui/screens/HomeScreen';
import { LevelScreen } from '../ui/screens/LevelScreen';
import { applyTokens } from '../ui/tokens';
import type { AppServices, CampaignInfo, Navigator, Screen } from './types';
import { installTestHook } from './testHook';

/** Coins for replaying an already finished level are scaled down so farming is not worth it. */
const REPLAY_COIN_SHARE = 0.4;
/** Workshop rooms pay half coins: the run's score is the main prize. */
const WORKSHOP_COIN_SHARE = 0.5;
const WORKSHOP_ATTEMPTS = 6;
/** Coins for finishing every room of a house for the first time. */
const HOUSE_BONUS = 100;
/** Hints for finishing a house: the only steady source of hints, so they stay precious. */
const HOUSE_HINT_REWARD = 1;

/**
 * Top-level application: owns the renderer, services and save, and switches between screens.
 */
export class App implements AppServices {
  readonly audio = new AudioEngine();
  readonly haptics = new HapticsService();
  readonly analytics = new MockAnalytics(import.meta.env.DEV);
  readonly ads: AdService;
  readonly purchases: PurchaseService;
  readonly leaderboard: LeaderboardService = leaderboardFromEnv(import.meta.env);
  readonly view: SceneView;
  readonly ui: HTMLElement;
  readonly nav: Navigator;
  private readonly overlay: HTMLElement;
  private screen: Screen | null = null;
  private levelCount = 0;
  private roomKinds: RoomKind[] = [];
  readonly campaign: CampaignInfo;
  private saveManager: SaveManager | null = null;

  private readonly rootEl: HTMLElement;

  constructor(root: HTMLElement) {
    applyTokens();
    const stage = h('div', { class: 'stage' });
    this.ui = h('div', { class: 'ui-layer' });
    this.overlay = h('div', { class: 'overlay-layer' });
    const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' } });
    root.append(stage, this.ui, this.overlay, live);
    this.rootEl = root;
    applyUiScale(root);
    // Rotation, folding, split screen and window resizes: rescale the interface, then let the
    // screen re-measure its HUD so the 3D view stays clear of it.
    new ResizeObserver(() => {
      applyUiScale(root);
      requestAnimationFrame(() => this.screen?.relayout?.());
    }).observe(root);
    setOverlayLayer(this.overlay);
    setLiveRegion(live);
    setPressFeedback(() => {
      this.audio.unlock();
      this.audio.ui();
      this.haptics.play('select');
    });
    this.view = new SceneView(stage);
    // Store builds made with VITE_MONETIZATION=off ship no stand-in ads or prices.
    // "admob" builds show real AdMob ads inside the Android app (none on the web) and no paid items yet.
    const mode = import.meta.env.VITE_MONETIZATION ?? 'mock';
    const monetized = mode === 'mock';
    if (mode === 'admob' && Capacitor.isNativePlatform()) {
      const admob = new AdMobAdService(adMobIdsFromEnv(import.meta.env), this.analytics, () =>
        toast(t('ads.unavailable')),
      );
      this.ads = admob;
      void admob.start();
    } else {
      // The web preview of an AdMob build keeps the "watch a video" offers (extra cuts, spare slab,
      // hint) working with the stand-in player, so the reward flow can be tried before release.
      this.ads =
        monetized || mode === 'admob'
          ? new MockAdService(new MockAdPresenter(this.overlay), this.analytics)
          : new NoAdService();
    }
    this.purchases = monetized
      ? new MockPurchaseService(new MockPurchaseConfirmer(), this.analytics)
      : new NoPurchaseService();
    this.nav = {
      home: () => this.showHome(),
      campaign: (index) => void this.playCampaign(index),
      workshop: () => void this.startWorkshopRun(),
      myHome: () => {
        if (myHomeOpen(this.save.data)) this.setScreen(() => new MyHomeScreen(this));
      },
    };
    const levelCount = (): number => this.levelCount;
    this.campaign = {
      get length(): number {
        return levelCount();
      },
      roomKind: (index) => this.roomKinds[index] ?? 'bathroom',
    };
  }

  get save(): SaveManager {
    if (!this.saveManager) throw new Error('save not loaded');
    return this.saveManager;
  }

  async boot(): Promise<void> {
    // The opening title plays while the save and the campaign load underneath it.
    const splash = splashWanted(location.search) ? playSplash(this.rootEl) : Promise.resolve();
    this.saveManager = await SaveManager.load(createStore());
    this.levelCount = await campaignSize();
    this.roomKinds = await campaignRoomKinds();
    this.save.update((d) => refreshQuestBoards(d, new Date(), workshopOpen(d)));
    this.applySettings();
    this.ads.setAdsRemoved(this.save.data.purchases.removeAds);
    this.view.start();
    this.installLifecycle();
    installTestHook(this);
    const params = new URLSearchParams(location.search);
    const direct = params.get('level');
    if (direct !== null) await this.playCampaign(Math.max(0, Number(direct) || 0));
    else this.showHome();
    await splash;
  }

  applySettings(): void {
    const s = this.save.data.settings;
    setLocale(s.locale);
    this.audio.setSfx(s.sound, s.soundVolume);
    this.audio.setMusic(s.music, s.musicVolume);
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

  syncLeaderboard(): void {
    const name = cleanName(this.save.data.workshop.playerName);
    if (!this.leaderboard.online || !name) return;
    void this.leaderboard.submit(name, playerStats(this.save.data));
  }

  private startLevel(level: LevelDef): void {
    const room = t(`room.${level.roomKind}`);
    const house = houseOfLevel(level.index);
    const copy = houseCopy(house);
    const look = customerOf(house);
    const position = level.index % LEVELS_PER_HOUSE;
    this.setScreen(
      () =>
        new LevelScreen(this, {
          level,
          mode: 'campaign',
          title: `${t('common.level', { n: level.index + 1 })}  ${room}`,
          subtitle: room,
          customer: { look, name: copy.customer, line: copy.lines[position % copy.lines.length] },
          story:
            position === 0
              ? { id: `house-${house}`, title: copy.title, text: copy.story, look, name: copy.customer }
              : undefined,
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

  /** Quest progress for one finished room; completed quests are announced with a toast. */
  private recordQuests(outcome: LevelOutcome, slotCount: number, workshop: boolean): void {
    const r = outcome.result;
    const done = this.save.update((d) =>
      recordQuestProgress(d, {
        levels: 1,
        cuts: r.cuts,
        perfects: r.perfectCount,
        stars3: r.stars === 3 ? 1 : 0,
        combo: outcome.maxCombo,
        workshop: workshop ? 1 : 0,
        cleanLevel: r.perfectCount === slotCount ? 1 : 0,
      }),
    );
    done.forEach((q, i) =>
      setTimeout(() => toast(t('quests.completed', { name: questName(q) }), 'good', 2400), 1600 + i * 900),
    );
  }

  private finishCampaignLevel(level: LevelDef, outcome: LevelOutcome): void {
    const r = outcome.result;
    const key = String(level.index);
    const previous = this.save.data.levels[key];
    const firstClear = !previous;
    const coins = firstClear ? r.coins : Math.round(r.coins * REPLAY_COIN_SHARE);
    const newBest = !!previous && r.composite > previous.best + 1e-9;
    const house = houseOfLevel(level.index);
    const houseDone = firstClear && level.index % LEVELS_PER_HOUSE === LEVELS_PER_HOUSE - 1;
    const bonus = houseDone ? HOUSE_BONUS : 0;
    this.save.update((d) => {
      d.levels[key] = {
        stars: Math.max(previous?.stars ?? 0, r.stars) as 1 | 2 | 3,
        best: Math.max(previous?.best ?? 0, r.composite),
      };
      d.unlocked = Math.max(d.unlocked, Math.min(level.index + 1, this.levelCount - 1));
      d.coins += coins + bonus;
      // Hints are kept scarce: one is earned for each finished house, none for single rooms.
      if (houseDone) d.hints += HOUSE_HINT_REWARD;
      d.stats.cuts += r.cuts;
      d.stats.perfects += r.perfectCount;
      d.stats.levelsCompleted += 1;
      d.stats.playSeconds += Math.round(outcome.seconds);
    });
    this.recordQuests(outcome, level.slots.length, false);
    void this.save.flush();
    this.syncLeaderboard();
    const copy = houseCopy(house);
    const line = houseDone ? copy.thanks : reactionLine(r.stars, level.seed);
    const hasNext = level.index + 1 < this.levelCount;
    openResults(this, {
      outcome,
      coins,
      slotCount: level.slots.length,
      newBest,
      roomName: t(`room.${level.roomKind}`),
      reaction: {
        portrait: portrait(
          customerOf(house),
          houseDone ? 'laugh' : expressionForStars(r.stars),
          72,
          copy.customer,
        ),
        line,
      },
      banner: houseDone
        ? `${t('house.done')} ${t('house.bonus', { n: HOUSE_BONUS })} ${t('house.hint', { n: HOUSE_HINT_REWARD })}`
        : undefined,
      onNext: hasNext ? () => void this.nextLevel(level.index + 1) : undefined,
      onReplay: () => this.startLevel(level),
      onHome: () => this.showHome(),
      onDouble: !this.ads.available
        ? undefined
        : async () => {
            const outcomeAd = await this.ads.showRewarded('coinMultiplier');
            if (outcomeAd !== 'rewarded') return 0;
            this.save.update((d) => (d.coins += coins));
            return coins;
          },
    });
  }

  // ---- Workshop ------------------------------------------------------------------------------------

  private async startWorkshopRun(): Promise<void> {
    if (!workshopOpen(this.save.data)) {
      toast(t('workshop.locked', { n: WORKSHOP_UNLOCK_LEVEL }), 'warn');
      return;
    }
    await this.playWorkshopRoom(newRun(Math.floor(Math.random() * 0xffffffff)));
  }

  private async playWorkshopRoom(run: WorkshopRun): Promise<void> {
    toast(t('workshop.preparing'));
    const level = await this.generateWorkshopLevel(run);
    if (!level) {
      toast(t('hint.none'), 'warn');
      this.showHome();
      return;
    }
    this.showWorkshopLevel(run, level);
  }

  private showWorkshopLevel(run: WorkshopRun, level: LevelDef): void {
    const own = homePattern(this.save.data, level.roomKind);
    this.setScreen(
      () =>
        new LevelScreen(this, {
          level,
          mode: 'workshop',
          title: t('workshop.room', { n: run.round + 1 }),
          subtitle: t(`room.${level.roomKind}`),
          pattern: own === DEFAULT_PATTERN ? undefined : own,
          onOutcome: (outcome) => this.finishWorkshopRoom(run, level, outcome),
          onRestart: () => this.showWorkshopLevel(run, level),
          onQuit: () => this.endWorkshopRun(run, true),
        }),
    );
  }

  /** Builds the next room at runtime; the generator only keeps rooms its solver can finish. */
  private async generateWorkshopLevel(run: WorkshopRun): Promise<LevelDef | null> {
    const { generateLevel, isGenerated } = await import('../levels/generator');
    await new Promise((r) => setTimeout(r, 30));
    const base = workshopParams(run, this.save.data.unlocked);
    for (let attempt = 0; attempt < WORKSHOP_ATTEMPTS; attempt++) {
      const result = generateLevel({ ...base, seed: (base.seed + attempt * 7919) >>> 0 });
      if (isGenerated(result)) return result.level;
    }
    return null;
  }

  private finishWorkshopRoom(run: WorkshopRun, level: LevelDef, outcome: LevelOutcome): void {
    const r = outcome.result;
    const step = advanceRun(run, r);
    const coins = Math.round(r.coins * WORKSHOP_COIN_SHARE);
    this.save.update((d) => {
      d.coins += coins;
      d.stats.cuts += r.cuts;
      d.stats.perfects += r.perfectCount;
      d.stats.levelsCompleted += 1;
      d.stats.playSeconds += Math.round(outcome.seconds);
    });
    this.recordQuests(outcome, level.slots.length, true);
    if (!step.continues) {
      this.endWorkshopRun(step.run, false);
      return;
    }
    openWorkshopRoom({
      round: step.run.round,
      stars: r.stars,
      gained: step.gained,
      score: step.run.score,
      streak: step.run.streak,
      coins,
      onNext: () => void this.nextWorkshopRoom(step.run),
      onFinish: () => this.endWorkshopRun(step.run, false),
    });
  }

  private async nextWorkshopRoom(run: WorkshopRun): Promise<void> {
    await this.ads.maybeShowInterstitial(this.save.data.stats.levelsCompleted);
    await this.playWorkshopRoom(run);
  }

  /** Records the run on the masters board and shows the summary. */
  private endWorkshopRun(run: WorkshopRun, quit: boolean): void {
    if (run.round === 0 || run.score <= 0) {
      this.showHome();
      return;
    }
    const entry = {
      name: this.save.data.workshop.playerName || t('workshop.defaultName'),
      score: run.score,
      streak: run.streak,
      date: new Date().toISOString().slice(0, 10),
    };
    const rank = this.save.update((d) => {
      d.workshop.bestScore = Math.max(d.workshop.bestScore, run.score);
      d.workshop.bestStreak = Math.max(d.workshop.bestStreak, run.streak);
      return addLeaderboardEntry(d, entry);
    });
    void this.save.flush();
    if (quit) this.showHome();
    openWorkshopSummary({
      rooms: run.round,
      score: run.score,
      rank,
      entries: this.save.data.workshop.leaderboard,
      mine: rank >= 0 ? entry : null,
      onAgain: () => void this.startWorkshopRun(),
      onHome: () => this.showHome(),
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
