import type { Match } from './types';

type Past = Pick<Match, 'starts_at' | 'venue' | 'max_players' | 'status' | 'internal'>;

const slot = (m: Past) => {
  const d = new Date(m.starts_at);
  return `${d.getDay()}|${d.getHours()}:${d.getMinutes()}|${m.venue.trim().toLocaleLowerCase('it')}|${m.max_players}|${!!m.internal}`;
};

/**
 * La partita «di sempre», da cui far partire la prossima: fra le ultime, giorno ora e campo che ricorrono di piu'.
 * Cosi' un recupero in un altro posto, o una partita annullata, non diventano il modello.
 */
export function usualMatch<T extends Past>(matches: T[]): T | undefined {
  const recent = [...matches].filter((m) => m.status !== 'cancelled').sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 8);
  const seen = new Map<string, number>();
  for (const m of recent) seen.set(slot(m), (seen.get(slot(m)) ?? 0) + 1);
  // a parita' vince la piu' recente, che nell'elenco viene prima
  return recent.reduce<T | undefined>((best, m) => (!best || seen.get(slot(m))! > seen.get(slot(best))! ? m : best), undefined);
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Il primo stesso giorno della settimana, alla stessa ora, che deve ancora venire e non ha gia' una partita. */
export function nextFreeWeek(from: Date, taken: string[], now = Date.now()): Date {
  const d = new Date(from);
  const busy = taken.map((t) => new Date(t));
  do d.setDate(d.getDate() + 7); while (d.getTime() < now || busy.some((b) => sameDay(b, d)));
  return d;
}
