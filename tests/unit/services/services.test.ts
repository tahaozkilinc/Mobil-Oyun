import { describe, expect, it } from 'vitest';
import type { AnalyticsEvent } from '../../../src/services/analytics';
import {
  DEFAULT_INTERSTITIAL_POLICY,
  interstitialAllowed,
  MockAdService,
  NoAdService,
} from '../../../src/services/ads';
import { MockPurchaseService, NoPurchaseService } from '../../../src/services/purchases';

const analytics = (): { track: (e: AnalyticsEvent) => void; events: AnalyticsEvent[] } => {
  const events: AnalyticsEvent[] = [];
  return { events, track: (e) => events.push(e) };
};

describe('ad services', () => {
  it('caps interstitials: grace period, every N levels, min interval, never when removed', () => {
    const p = DEFAULT_INTERSTITIAL_POLICY;
    expect(interstitialAllowed(p, p.graceLevels - 1, null, 0, false)).toBe(false);
    expect(interstitialAllowed(p, p.graceLevels, null, 0, false)).toBe(true);
    expect(interstitialAllowed(p, p.graceLevels + 1, null, 0, false)).toBe(false);
    expect(interstitialAllowed(p, p.graceLevels, 0, p.minIntervalMs - 1, false)).toBe(false);
    expect(interstitialAllowed(p, p.graceLevels, null, 0, true)).toBe(false);
  });

  it('the mock rewards a watched ad and reports it', async () => {
    const a = analytics();
    const ads = new MockAdService({ present: () => Promise.resolve(true) }, a);
    expect(ads.available).toBe(true);
    expect(await ads.showRewarded('hint')).toBe('rewarded');
    expect(a.events).toHaveLength(1);
  });

  it('the store build without an ad network never shows or rewards anything', async () => {
    const ads = new NoAdService();
    expect(ads.available).toBe(false);
    expect(await ads.showRewarded('spareSlab')).toBe('unavailable');
    expect(await ads.maybeShowInterstitial(100)).toBe(false);
  });
});

describe('purchase services', () => {
  it('the mock grants only after confirmation and restores what was bought', async () => {
    let answer = false;
    const shop = new MockPurchaseService({ confirm: () => Promise.resolve(answer) }, analytics());
    expect(await shop.purchase('removeAds')).toEqual({ ok: false, reason: 'cancelled' });
    answer = true;
    expect(await shop.purchase('removeAds')).toEqual({ ok: true });
    expect(await shop.restore()).toEqual(['removeAds']);
  });

  it('the store build without billing sells nothing', async () => {
    const shop = new NoPurchaseService();
    expect(shop.available).toBe(false);
    expect((await shop.purchase('packModern')).ok).toBe(false);
    expect(await shop.restore()).toEqual([]);
  });
});
