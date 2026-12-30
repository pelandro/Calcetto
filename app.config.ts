import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

/** Identificativo dell'app negli store: cambialo prima della prima pubblicazione se il nome e' gia' preso. */
const APP_ID = process.env.APP_ID ?? 'it.terzotempo.app';
/** Lo assegna `eas init`: serve alle build e alle notifiche push. */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? '';
const inviteHost = process.env.EXPO_PUBLIC_INVITE_HOST;
const googleServices = './google-services.json';
/** Su Android le notifiche passano da Firebase: senza il suo file il telefono non si puo' registrare. */
const androidPush = existsSync(googleServices);

const config: ExpoConfig = {
  name: 'Ognissanti FC',
  slug: 'ognissanti',
  scheme: 'ognissanti',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: '#F4F1EC',
  primaryColor: '#7E1518',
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
      backgroundColor: '#7E1518',
    },
    // necessario solo per le notifiche push su Android (vedi docs/DISTRIBUZIONE.md)
    googleServicesFile: androidPush ? googleServices : undefined,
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
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 160, backgroundColor: '#7E1518' }],
    'expo-font',
    'expo-image',
    'expo-sharing',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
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
    ['expo-notifications', { icon: './assets/notification.png', color: '#7E1518', defaultChannel: 'default' }],
    './plugins/with-android-look',
  ],
  experiments: { typedRoutes: true },
  extra: { eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined, androidPush },
};

export default config;
