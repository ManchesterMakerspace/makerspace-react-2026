import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'org.manchestermakerspace.portal',
  appName: 'Makerspace',
  webDir: 'dist-native',
  // Capacitor's debug logs include complete plugin arguments, including gift PDFs.
  android: { loggingBehavior: 'none' },
  server: { androidScheme: 'https' },
};
export default config;
