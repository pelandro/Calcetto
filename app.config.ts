import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

/** Identificativo dell'app negli store: cambialo prima della prima pubblicazione se il nome e' gia' preso. */
const APP_ID = process.env.APP_ID ?? 'it.terzotempo.app';
const inviteHost = process.env.EXPO_PUBLIC_INVITE_HOST;
const googleServices = './google-services.json';

const config: ExpoConfig = {
  name: 'Terzo Tempo',
  slug: 'terzo-tempo',
  scheme: 'terzotempo',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: '#0B1E20',
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    associatedDomains: inviteHost ? [`applinks:${inviteHost}`] : undefined,
    config: { usesNonExemptEncryption: false },
    infoPlist: { CFBundleDevelopmentRegion: 'it', CFBundleAllowMixedLocalizations: true },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-mono.png',
      backgroundColor: '#0B1E20',
    },
    // necessario solo per le notifiche push su Android (vedi docs/DISTRIBUZIONE.md)
    googleServicesFile: existsSync(googleServices) ? googleServices : undefined,
    intentFilters: inviteHost
      ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: inviteHost, pathPrefix: '/join' }], category: ['BROWSABLE', 'DEFAULT'] }]
      : undefined,
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-status-bar',
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 160, backgroundColor: '#0B1E20' }],
    'expo-font',
    'expo-image',
    'expo-sharing',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
    'expo-localization',
    'expo-apple-authentication',
    '@react-native-community/datetimepicker',
    ['expo-image-picker', {
      photosPermission: 'Terzo Tempo usa la foto che scegli per la tua carta giocatore.',
      cameraPermission: 'Terzo Tempo usa la fotocamera per scattare la foto della tua carta giocatore.',
      microphonePermission: false,
    }],
    ['expo-notifications', { icon: './assets/notification.png', color: '#DDF247', defaultChannel: 'default' }],
  ],
  experiments: { typedRoutes: true },
  extra: { eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined },
};

export default config;
