interface ImportMetaEnv {
  /**
   * "mock": stand-in ads and prices (development). "admob": real AdMob ads in the Android app, no
   * paid items yet. "off": no ads and no paid items.
   */
  readonly VITE_MONETIZATION?: 'mock' | 'admob' | 'off';
  /** Real AdMob ad unit ids; Google's test ids are used when these are empty. */
  readonly VITE_ADMOB_REWARDED_ID?: string;
  readonly VITE_ADMOB_INTERSTITIAL_ID?: string;
}
