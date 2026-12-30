import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { AsyncStorage } from './storage';
import { supabase } from './supabase';

const KEY = 'tt.push-token';
const native = Platform.OS !== 'web';

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** 'unavailable': simulatore, web, o app compilata senza un progetto per le push. In quel caso non si chiede il permesso a vuoto. */
export type PushState = 'granted' | 'denied' | 'undetermined' | 'unavailable';
const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
// senza Firebase il telefono Android non ha un indirizzo a cui spedire: dire «notifiche attive» sarebbe falso
const configured = !!projectId && (Platform.OS !== 'android' || Constants.expoConfig?.extra?.androidPush === true);

export async function pushState(): Promise<PushState> {
  if (!native || !Device.isDevice || !configured) return 'unavailable';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Chiede il permesso (se serve) e registra il telefono. */
export async function enablePush(): Promise<PushState> {
  if ((await pushState()) === 'unavailable') return 'unavailable';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Partite e pagelle',
      // eslint-disable-next-line import/namespace -- enum riesportato con export *, il plugin non lo vede
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#E9B666',
    });
  }
  const { granted, canAskAgain } = await Notifications.requestPermissionsAsync();
  if (!granted) return canAskAgain ? 'undetermined' : 'denied';
  await syncPushToken();
  return 'granted';
}

/** A ogni avvio: i token possono cambiare. Non chiede mai permessi. */
export async function syncPushToken() {
  if (!projectId || (await pushState()) !== 'granted') return;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: data, p_platform: Platform.OS });
    if (!error) await AsyncStorage.setItem(KEY, data);
  } catch (e) {
    // senza rete o senza credenziali push l'app funziona comunque: si riprova al prossimo avvio
    console.warn('Registrazione push non riuscita', e);
  }
}

/** Numero sull'icona: quante pagelle aspettano ancora i tuoi voti. Le push lo aggiornano ad app chiusa.
 *  Solo su iPhone: su Android il pallino lo mette il telefono, e portare il numero a zero cancellerebbe le notifiche dalla tendina. */
export async function setBadge(n: number) {
  if (Platform.OS === 'ios') await Notifications.setBadgeCountAsync(n).catch(() => {}); // senza permesso l'icona resta com'e'
}

export async function unregisterPush() {
  await setBadge(0);
  const token = await AsyncStorage.getItem(KEY);
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token });
  await AsyncStorage.removeItem(KEY);
}

/** Percorso da aprire quando si tocca una notifica. */
export function routeFor(n: { kind?: unknown; match_id?: unknown }): string {
  if (typeof n.match_id !== 'string') return n.kind === 'season_closed' ? '/season/last/recap' : n.kind === 'role_changed' ? '/league' : '/';
  if (n.kind === 'voting_open' || n.kind === 'voting_reminder') return `/match/${n.match_id}/vote`;
  if (n.kind === 'results_published') return `/match/${n.match_id}/reveal`;
  if (n.kind === 'result_reminder') return `/match/${n.match_id}/result`;
  return `/match/${n.match_id}`;
}
