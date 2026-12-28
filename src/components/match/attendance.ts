import type { Attendance } from '@/data/hooks';
import { perSide, versus } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { count } from '@/lib/format';

/** "7 confermati, 1 in forse, ne mancano 2". La versione breve sta su una riga d'elenco. */
export function attendanceLine(a: Attendance, m: Pick<Match, 'max_players'>, short = false): string {
  const n = perSide(m);
  const here = a.squad.length;
  const extra = [a.maybe.length && `${a.maybe.length} in forse`, a.waiting.length && `${a.waiting.length} in attesa`].filter(Boolean);
  if (short) return [`${here} per il ${versus(n)}`, ...extra].join(', ');
  const need = here < n ? (n - here === 1 ? 'ne manca 1' : `ne mancano ${n - here}`) : here === n ? 'siete giusti' : count(here - n, 'cambio', 'cambi');
  return [count(here, 'confermato', 'confermati'), ...extra, need].join(', ');
}
