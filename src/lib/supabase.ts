import { createClient, processLock } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { Database } from './database.types';
import { env } from './env';
import { sessionStorage } from './storage';

export const supabase = createClient<Database>(env.supabaseUrl || 'http://localhost', env.supabaseKey || 'missing', {
  auth: {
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
