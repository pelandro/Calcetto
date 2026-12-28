import * as Calendar from 'expo-calendar/legacy';
import { Platform } from 'react-native';
import type { Match } from '@/domain/types';

export const canAddToCalendar = Platform.OS !== 'web';

/** Apre la scheda del telefono gia' compilata: l'app non legge ne' scrive il calendario da sola. */
export async function addToCalendar(m: Match, leagueName: string) {
  // prima di iOS 17 la scheda vuole il permesso
  if (Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) < 17 && !(await Calendar.requestCalendarPermissionsAsync()).granted) {
    throw new Error('Per aggiungere la partita consenti l\'accesso al calendario nelle impostazioni del telefono.');
  }
  await Calendar.createEventInCalendarAsync({
    title: `Calcetto, ${leagueName}`,
    startDate: new Date(m.starts_at),
    endDate: new Date(new Date(m.starts_at).getTime() + m.duration_min * 60_000),
    location: [m.venue, m.address].filter(Boolean).join(', '),
    notes: m.notes ?? undefined,
  }).catch(() => { throw new Error('Non riesco ad aprire il calendario di questo telefono.'); });
}
