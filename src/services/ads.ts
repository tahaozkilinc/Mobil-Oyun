import type { AnalyticsService } from './analytics';

export type RewardedPlacement =
  'extraCuts' | 'restoreScrap' | 'hint' | 'skipLevel' | 'coinMultiplier' | 'spareSlab';
export type RewardedOutcome = 'rewarded' | 'closed' | 'unavailable';

/** What the game needs from an ad network; never call it during active play. */
export interface AdService {
  /** False when the build has no ad network: callers hide every ad-gated option. */
  readonly available: boolean;
  showRewarded(placement: RewardedPlacement): Promise<RewardedOutcome>;
  /** Between levels only; returns true if an ad was actually shown. */
  maybeShowInterstitial(levelsCompleted: number): Promise<boolean>;
  setAdsRemoved(removed: boolean): void;
  /** True when the player's region needs a way to change their ad consent (shown in Settings). */
  readonly hasPrivacyOptions?: boolean;
  showPrivacyOptions?(): Promise<void>;
}

export interface InterstitialPolicy {
  /** No interstitials before this many completed levels. */
  readonly graceLevels: number;
  /** Show at most one every N completed levels. */
  readonly everyLevels: number;
  /** And never more often than this. */
  readonly minIntervalMs: number;
}

export const DEFAULT_INTERSTITIAL_POLICY: InterstitialPolicy = {
  graceLevels: 8,
  everyLevels: 4,
  minIntervalMs: 180_000,
};

/** Pure frequency-cap decision, unit tested. */
export function interstitialAllowed(
  policy: InterstitialPolicy,
  levelsCompleted: number,
  lastShownAt: number | null,
  now: number,
  adsRemoved: boolean,
): boolean {
  if (adsRemoved) return false;
  if (levelsCompleted < policy.graceLevels) return false;
  if (levelsCompleted % policy.everyLevels !== 0) return false;
  return lastShownAt === null || now - lastShownAt >= policy.minIntervalMs;
}

export interface AdPresenter {
  /** Shows a stand-in ad screen; resolves true when watched to the end. */
  present(kind: 'rewarded' | 'interstitial', seconds: number): Promise<boolean>;
}

/**
 * Mock network: shows a short labelled placeholder instead of a real ad and always fills. Swap in
 * an AdMob/AppLovin adapter implementing AdService for release.
 */
export class MockAdService implements AdService {
  readonly available = true;
  private adsRemoved = false;
  private lastInterstitial: number | null = null;

  constructor(
    private readonly presenter: AdPresenter,
    private readonly analytics: AnalyticsService,
    private readonly policy: InterstitialPolicy = DEFAULT_INTERSTITIAL_POLICY,
    private readonly rewardedSeconds = 2,
  ) {}

  setAdsRemoved(removed: boolean): void {
    this.adsRemoved = removed;
  }

  async showRewarded(placement: RewardedPlacement): Promise<RewardedOutcome> {
    const watched = await this.presenter.present('rewarded', this.rewardedSeconds);
    this.analytics.track({ name: 'ad_shown', format: 'rewarded', placement, rewarded: watched });
    return watched ? 'rewarded' : 'closed';
  }

  async maybeShowInterstitial(levelsCompleted: number): Promise<boolean> {
    const now = Date.now();
    if (!interstitialAllowed(this.policy, levelsCompleted, this.lastInterstitial, now, this.adsRemoved))
      return false;
    this.lastInterstitial = now;
    await this.presenter.present('interstitial', 2);
    this.analytics.track({
      name: 'ad_shown',
      format: 'interstitial',
      placement: 'between_levels',
      rewarded: false,
    });
    return true;
  }
}

/** Store builds without an ad SDK: nothing is shown and no reward is ever granted. */
export class NoAdService implements AdService {
  readonly available = false;

  showRewarded(_placement: RewardedPlacement): Promise<RewardedOutcome> {
    return Promise.resolve('unavailable');
  }

  maybeShowInterstitial(_levelsCompleted: number): Promise<boolean> {
    return Promise.resolve(false);
  }

  setAdsRemoved(_removed: boolean): void {
    // Nothing to switch off.
  }
}
