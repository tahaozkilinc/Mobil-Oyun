import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor-community/admob', () => ({
  AdMob: {},
  AdmobConsentStatus: { REQUIRED: 'REQUIRED' },
  InterstitialAdPluginEvents: {},
  RewardAdPluginEvents: {},
}));

const { ADMOB_TEST_IDS, adMobIdsFromEnv } = await import('../../../src/services/admob');

describe('adMobIdsFromEnv', () => {
  it('falls back to Google test ads when no ids are set', () => {
    expect(adMobIdsFromEnv({})).toEqual({ ...ADMOB_TEST_IDS, testing: true });
    expect(adMobIdsFromEnv({ VITE_ADMOB_REWARDED_ID: '  ' }).testing).toBe(true);
  });

  it('uses the real ids and leaves test mode when both are set', () => {
    const ids = adMobIdsFromEnv({
      VITE_ADMOB_REWARDED_ID: 'ca-app-pub-1/2',
      VITE_ADMOB_INTERSTITIAL_ID: 'ca-app-pub-1/3',
    });
    expect(ids).toEqual({ rewarded: 'ca-app-pub-1/2', interstitial: 'ca-app-pub-1/3', testing: false });
  });

  it('stays in test mode while one id is still a test id', () => {
    expect(adMobIdsFromEnv({ VITE_ADMOB_REWARDED_ID: 'ca-app-pub-1/2' }).testing).toBe(true);
  });
});
