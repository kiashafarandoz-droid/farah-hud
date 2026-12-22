import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'FARAH HUD',
  slug: 'farah-hud',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  android: {
    package: 'com.farahandoz.farahhud',
    permissions: [
      'android.permission.INTERNET',
      'android.permission.RECORD_AUDIO',
      'android.permission.POST_NOTIFICATIONS',
    ],
    adaptiveIcon: {
      backgroundColor: '#06101C',
    },
  },
  plugins: ['expo-secure-store', './plugins/withFarahVoice.js'],
};

export default config;
