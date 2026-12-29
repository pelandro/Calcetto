import { createClient, processLock, type Session } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { Database } from './database.types';
import { env } from './env';
import { sessionStorage } from './storage';

const url = env.supabaseUrl || 'http://localhost';
const key = env.supabaseKey || 'missing';
// È il nome che supabase-js userebbe da sé: chi ha già fatto l'accesso resta dentro.
const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

/**
 * Se il rinnovo dell'accesso fallisce per la rete, supabase-js spedisce la richiesta da anonimo e il server
 * risponde «non hai i permessi»: una risposta data senza campo andrebbe persa. Meglio non farla partire:
 * è un problema di rete, e chi può riprova.
 */
const guardedFetch: typeof fetch = async (input, init) => {
  const anonymous = new Headers(init?.headers).get('Authorization') === `Bearer ${key}`;
  if (anonymous && !String(input).includes('/auth/v1/') && (await storedSession())) {
    throw new TypeError('Network request failed: accesso da rinnovare');
  }
  return fetch(input, init);
};

export const supabase = createClient<Database>(url, key, {
  global: { fetch: guardedFetch },
  auth: {
    storageKey,
    storage: sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
    ...(Platform.OS === 'web' ? {} : { lock: processLock }),
  },
});

// In background i timer si fermano: il rinnovo del token riparte quando l'app torna davanti.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * La sessione salvata sul telefono, senza passare dalla rete. Quando è scaduta e non c'è campo,
 * supabase-js ci prova per mezzo minuto e poi risponde «nessuna sessione», anche se è ancora lì.
 */
export async function storedSession(): Promise<Session | null> {
  try {
    const s = JSON.parse((await sessionStorage.getItem(storageKey)) ?? 'null') as Session | null;
    return s?.refresh_token && s.user ? s : null;
  } catch {
    return null;
  }
}
