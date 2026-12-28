import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { AsyncStorage } from './storage';
import { supabase } from './supabase';

const KEY = 'tt.error';
interface Report { message: string; stack: string | null; app: string }

const app = `${Constants.expoConfig?.version ?? '?'} ${Platform.OS} ${Platform.Version ?? ''}`.trim();
let last = '';

/**
 * Registra un errore imprevisto nel nostro database: messaggio, punto del codice e versione, nient'altro.
 * Un errore grave chiude l'app prima che l'invio finisca, quindi si scrive prima sul telefono.
 */
export async function reportError(e: unknown) {
  try {
    const error = e instanceof Error ? e : new Error(String(e));
    if (error.message === last) return;
    last = error.message;
    const report: Report = { message: `${error.name}: ${error.message}`, stack: error.stack ?? null, app };
    await AsyncStorage.setItem(KEY, JSON.stringify(report));
    await sendPendingError();
  } catch {
    // segnalare un errore non deve mai crearne un altro
  }
}

/** Quello rimasto sul telefono dall'ultima volta. */
export async function sendPendingError() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw || !(await supabase.auth.getSession()).data.session) return;
    const r = JSON.parse(raw) as Report;
    const { error } = await supabase.rpc('report_error', { p_message: r.message, p_stack: r.stack ?? undefined, p_app: r.app });
    if (!error) await AsyncStorage.removeItem(KEY);
  } catch {
    // si riprova al prossimo avvio
  }
}

/** Errori fuori dalle schermate (timer, gesti, notifiche). La reazione normale del sistema resta. */
export function watchErrors() {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.addEventListener('error', (e) => void reportError(e.error ?? e.message));
    return;
  }
  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((e, fatal) => {
    void reportError(e);
    previous?.(e, fatal);
  });
}
