import type { ExpoConfig } from 'expo/config';
import settings from './trek.config.json';

const locationUse = 'Shows where you are on the trail, records your track and warns you if you leave the route, even with the screen locked.';
const locationUseHe = 'מציג את מיקומך על השביל, מקליט את המסלול ומתריע אם סטית ממנו, גם כשהמסך נעול.';

const config: ExpoConfig = {
  name: 'Pillar of Fire',
  slug: 'pillar-of-fire',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    bundleIdentifier: settings.bundleId,
    supportsTablet: false,
    infoPlist: {
      UIBackgroundModes: ['location', 'audio'],
      NSLocationWhenInUseUsageDescription: locationUse,
      NSLocationAlwaysAndWhenInUseUsageDescription: locationUse,
      ITSAppUsesNonExemptEncryption: false,
      // Shows the app's folder in the Files app, so trek backups can be copied off the phone.
      UIFileSharingEnabled: true,
      LSSupportsOpeningDocumentsInPlace: true,
    },
  },
  android: { package: settings.bundleId },
  locales: {
    en: { ios: { CFBundleDisplayName: 'Pillar of Fire', NSLocationWhenInUseUsageDescription: locationUse, NSLocationAlwaysAndWhenInUseUsageDescription: locationUse } },
    he: { ios: { CFBundleDisplayName: 'עמוד האש', NSLocationWhenInUseUsageDescription: locationUseHe, NSLocationAlwaysAndWhenInUseUsageDescription: locationUseHe } },
  } as ExpoConfig['locales'],
  plugins: [
    '@maplibre/maplibre-react-native',
    // No supportsRTL here: it would be re-applied at every launch and undo the language picked in the app.
    ['expo-localization', { supportedLocales: ['en', 'he'] }],
    ['expo-location', {
      locationWhenInUsePermission: locationUse,
      locationAlwaysAndWhenInUsePermission: locationUse,
      motionUsagePermission: false,
      isIosBackgroundLocationEnabled: true,
    }],
    'expo-sqlite',
    'expo-sharing',
  ],
  extra: { packUrl: settings.packUrl },
};

export default config;
