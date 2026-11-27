import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shabbir.lifeos',
  appName: 'LifeOS',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
