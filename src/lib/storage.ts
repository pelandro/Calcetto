import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Sessione nel portachiavi (iOS) / Keystore (Android). La sessione puo' superare i 2 KB
 * consigliati per singola voce, quindi viene spezzata.
 */
const CHUNK = 1800;

const secure = {
  async getItem(key: string) {
    try {
      const n = Number(await SecureStore.getItemAsync(`${key}.n`));
      if (!n) return null;
      const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
      return parts.some((p) => p === null) ? null : parts.join('');
    } catch (e) {
      // Portachiavi non leggibile: meglio chiedere di nuovo l'accesso che restare fermi all'avvio.
      console.warn('Portachiavi non leggibile', e);
      return null;
    }
  },
  async setItem(key: string, value: string) {
    const n = Math.ceil(value.length / CHUNK);
    const old = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(n));
    for (let i = n; i < old; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    await SecureStore.deleteItemAsync(`${key}.n`);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
};

export const sessionStorage = Platform.OS === 'web' ? AsyncStorage : secure;
export { AsyncStorage };

/** Uscendo dall'account restano solo le scelte del telefono: niente bozze di voti o risultati a chi entra dopo. */
export async function forgetUserData() {
  const mine = (await AsyncStorage.getAllKeys()).filter((k) => k === 'tt.league' || k === 'tt.error' || ['tt.vote.', 'tt.risultato.', 'tt.seen.'].some((p) => k.startsWith(p)));
  if (mine.length) await AsyncStorage.multiRemove(mine);
}
