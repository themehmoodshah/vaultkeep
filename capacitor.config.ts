import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vaultkeep.app',
  appName: 'VaultKeep',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#F8FAFC',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_vaultkeep',
      iconColor: '#0F766E',
    },
  },
};

export default config;
