import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { AsyncStorage } from './storage';

const DAY = 86_400_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 14 * DAY,
      // un rifiuto del server non cambia ritentando: si riprova solo per problemi di rete
      retry: (n, e) => n < 2 && (e as { code?: string }).code === 'offline',
    },
    // le mutazioni senza coda offline devono fallire subito, non restare appese
    mutations: { networkMode: 'always', retry: false },
  },
});

export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'tt.cache', throttleTime: 1500 });
export const PERSIST_MAX_AGE = 14 * DAY;
/** Da cambiare quando cambia la forma dei dati in cache. */
export const CACHE_VERSION = '1';

if (Platform.OS !== 'web') {
  onlineManager.setEventListener((set) => NetInfo.addEventListener((s) => set(s.isConnected !== false)));
  AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
}
