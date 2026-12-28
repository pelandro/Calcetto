import type { Attendance } from '@/data/hooks';
import { perSide, versus } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { count } from '@/lib/format';

/** "Siete in 7, ne mancano 2 per il 9 contro 9". La versione breve sta su una riga d'elenco. */
export function attendanceLine(a: Attendance, m: Pick<Match, 'max_players'>, short = false): string {
  const n = perSide(m);
  const here = a.squad.length;
  const extra = [a.maybe.length && `${a.maybe.length} in forse`, a.waiting.length && `${a.waiting.length} in attesa`].filter(Boolean);
  if (short) return [`${here} per il ${versus(n)}`, ...extra].join(', ');
  const people = [count(here, 'confermato', 'confermati'), ...extra].join(', ');
  const need = here < n ? `${n - here === 1 ? 'Ne manca 1' : `Ne mancano ${n - here}`} per il ${versus(n)}` : here === n ? `Siete giusti per il ${versus(n)}` : `Per il ${versus(n)} ${here - n === 1 ? 'c\'è 1 cambio' : `ci sono ${here - n} cambi`}`;
  return `${people}. ${need}.`;
}
