import {
  AdMob,
  AdmobConsentStatus,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import type { AnalyticsService } from './analytics';
import type { AdService, InterstitialPolicy, RewardedOutcome, RewardedPlacement } from './ads';
import { DEFAULT_INTERSTITIAL_POLICY, interstitialAllowed } from './ads';

/**
 * AdMob ids. Google's public sample ids are the default, so development builds only ever show test
 * ads (clicking real ads of your own app gets the AdMob account closed). Release builds set the
 * real ids through VITE_ADMOB_REWARDED_ID and VITE_ADMOB_INTERSTITIAL_ID; the app id lives in
 * android/app/src/main/res/values/admob.xml.
 */
export const ADMOB_TEST_IDS = {
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
} as const;

export interface AdMobIds {
  readonly rewarded: string;
  readonly interstitial: string;
}

export function adMobIdsFromEnv(env: {
  VITE_ADMOB_REWARDED_ID?: string;
  VITE_ADMOB_INTERSTITIAL_ID?: string;
}): AdMobIds & { readonly testing: boolean } {
  const rewarded = env.VITE_ADMOB_REWARDED_ID?.trim() || ADMOB_TEST_IDS.rewarded;
  const interstitial = env.VITE_ADMOB_INTERSTITIAL_ID?.trim() || ADMOB_TEST_IDS.interstitial;
  const testing = rewarded === ADMOB_TEST_IDS.rewarded || interstitial === ADMOB_TEST_IDS.interstitial;
  return { rewarded, interstitial, testing };
}

/** Wait after a failed load before asking the network again. */
const RETRY_MS = 30_000;

/** Real ads through Google AdMob, with Google's consent form (UMP) for the EEA, UK and others. */
export class AdMobAdService implements AdService {
  readonly available = true;
  private adsRemoved = false;
  private lastInterstitial: number | null = null;
  private ready: Promise<boolean> | null = null;
  private rewardedLoaded = false;
  private interstitialLoaded = false;
  private privacyOptions = false;

  constructor(
    private readonly ids: AdMobIds & { readonly testing: boolean },
    private readonly analytics: AnalyticsService,
    private readonly onUnavailable: () => void = () => undefined,
    private readonly policy: InterstitialPolicy = DEFAULT_INTERSTITIAL_POLICY,
  ) {}

  /** Starts the SDK once: consent first, then the first ads load in the background. */
  start(): Promise<boolean> {
    this.ready ??= this.init().catch(() => false);
    return this.ready;
  }

  /** True when the player's region needs a way to change their ad consent (shown in Settings). */
  get hasPrivacyOptions(): boolean {
    return this.privacyOptions;
  }

  async showPrivacyOptions(): Promise<void> {
    await AdMob.showPrivacyOptionsForm();
  }

  setAdsRemoved(removed: boolean): void {
    this.adsRemoved = removed;
  }

  async showRewarded(placement: RewardedPlacement): Promise<RewardedOutcome> {
    if (!(await this.start()) || !this.rewardedLoaded) {
      void this.loadRewarded();
      this.onUnavailable();
      return 'unavailable';
    }
    this.rewardedLoaded = false;
    let rewarded = false;
    const handle = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => (rewarded = true));
    try {
      const item = await AdMob.showRewardVideoAd();
      if (item && item.amount > 0) rewarded = true;
    } catch {
      // Closed early or failed to show: no reward.
    } finally {
      await handle.remove();
      void this.loadRewarded();
    }
    this.analytics.track({ name: 'ad_shown', format: 'rewarded', placement, rewarded });
    return rewarded ? 'rewarded' : 'closed';
  }

  async maybeShowInterstitial(levelsCompleted: number): Promise<boolean> {
    const now = Date.now();
    if (!interstitialAllowed(this.policy, levelsCompleted, this.lastInterstitial, now, this.adsRemoved))
      return false;
    if (!(await this.start()) || !this.interstitialLoaded) {
      void this.loadInterstitial();
      return false;
    }
    this.interstitialLoaded = false;
    this.lastInterstitial = now;
    let done: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => (done = resolve));
    const handles = await Promise.all([
      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => done()),
      AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => done()),
    ]);
    try {
      await AdMob.showInterstitial();
      await closed;
    } catch {
      return false;
    } finally {
      await Promise.all(handles.map((h) => h.remove()));
      void this.loadInterstitial();
    }
    this.analytics.track({
      name: 'ad_shown',
      format: 'interstitial',
      placement: 'between_levels',
      rewarded: false,
    });
    return true;
  }

  private async init(): Promise<boolean> {
    await AdMob.initialize({ initializeForTesting: this.ids.testing });
    let info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED)
      info = await AdMob.showConsentForm();
    this.privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
    if (!info.canRequestAds) return false;
    void this.loadRewarded();
    void this.loadInterstitial();
    return true;
  }

  private loadingRewarded = false;
  private async loadRewarded(): Promise<void> {
    if (this.rewardedLoaded || this.loadingRewarded || !(await this.ready)) return;
    this.loadingRewarded = true;
    try {
      await AdMob.prepareRewardVideoAd({ adId: this.ids.rewarded, isTesting: this.ids.testing });
      this.rewardedLoaded = true;
    } catch {
      setTimeout(() => void this.loadRewarded(), RETRY_MS);
    } finally {
      this.loadingRewarded = false;
    }
  }

  private loadingInterstitial = false;
  private async loadInterstitial(): Promise<void> {
    if (this.interstitialLoaded || this.loadingInterstitial || !(await this.ready)) return;
    this.loadingInterstitial = true;
    try {
      await AdMob.prepareInterstitial({ adId: this.ids.interstitial, isTesting: this.ids.testing });
      this.interstitialLoaded = true;
    } catch {
      setTimeout(() => void this.loadInterstitial(), RETRY_MS);
    } finally {
      this.loadingInterstitial = false;
    }
  }
}
