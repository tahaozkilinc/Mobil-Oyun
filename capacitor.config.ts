import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fayansustasi.app',
  appName: 'Fayans Ustasi',
  webDir: 'dist',
  backgroundColor: '#1f3f7a',
  ios: { contentInset: 'never' },
  android: { allowMixedContent: false },
};

export default config;
