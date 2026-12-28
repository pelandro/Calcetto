import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

/** Identificativo dell'app negli store: cambialo prima della prima pubblicazione se il nome e' gia' preso. */
const APP_ID = process.env.APP_ID ?? 'it.terzotempo.app';
/** Lo assegna `eas init`: serve alle build e alle notifiche push. */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? '';
const inviteHost = process.env.EXPO_PUBLIC_INVITE_HOST;
const googleServices = './google-services.json';

const config: ExpoConfig = {
  name: 'Ognissanti FC',
  slug: 'ognissanti',
  scheme: 'ognissanti',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: '#F2F3F5',
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    associatedDomains: inviteHost ? [`applinks:${inviteHost}`] : undefined,
    // Ogni versione su TestFlight vuole un numero nuovo: su GitHub e' quello dell'esecuzione.
    buildNumber: process.env.IOS_BUILD_NUMBER ?? '1',
    config: { usesNonExemptEncryption: false },
    infoPlist: { CFBundleDevelopmentRegion: 'it', CFBundleAllowMixedLocalizations: true },
  },
  android: {
    package: APP_ID,
    // Android installa un aggiornamento solo se il numero cresce.
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-mono.png',
      backgroundColor: '#2453DC',
    },
    // necessario solo per le notifiche push su Android (vedi docs/DISTRIBUZIONE.md)
    googleServicesFile: existsSync(googleServices) ? googleServices : undefined,
    intentFilters: inviteHost
      ? [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: inviteHost, pathPrefix: '/join' }], category: ['BROWSABLE', 'DEFAULT'] }]
      : undefined,
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.SYSTEM_ALERT_WINDOW',
      // la partita si aggiunge dalla scheda del calendario di sistema: nessun accesso ai suoi eventi
      'android.permission.READ_CALENDAR', 'android.permission.WRITE_CALENDAR'],
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-status-bar',
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 160, backgroundColor: '#2453DC' }],
    'expo-font',
    'expo-image',
    'expo-sharing',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
    'expo-localization',
    'expo-apple-authentication',
    '@react-native-community/datetimepicker',
    ['expo-image-picker', {
      photosPermission: 'Ognissanti FC usa la foto che scegli per la tua carta giocatore.',
      cameraPermission: 'Ognissanti FC usa la fotocamera per scattare la foto della tua carta giocatore.',
      microphonePermission: false,
    }],
    ['expo-calendar', {
      calendarPermission: 'Ognissanti FC apre il calendario solo per aggiungere la partita che scegli.',
      // la libreria li prevede e Apple pretende una spiegazione, anche se l'app non li chiede mai
      remindersPermission: 'Ognissanti FC non usa i promemoria.',
    }],
    ['expo-notifications', { icon: './assets/notification.png', color: '#2350EB', defaultChannel: 'default' }],
  ],
  experiments: { typedRoutes: true },
  extra: { eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined },
};

export default config;
