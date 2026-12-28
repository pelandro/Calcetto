import type { Attendance } from '@/data/hooks';
import { needed } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { count } from '@/lib/format';

/** "7 confermati, 1 in forse, ne mancano 2". */
export function attendanceLine(a: Attendance, m: Pick<Match, 'max_players' | 'internal'>): string {
  const n = needed(m);
  const here = a.squad.length;
  const extra = [a.maybe.length && `${a.maybe.length} in forse`, a.waiting.length && `${a.waiting.length} in attesa`].filter(Boolean);
  const need = here < n ? (n - here === 1 ? 'ne manca 1' : `ne mancano ${n - here}`) : here === n ? 'siete giusti' : count(here - n, 'cambio', 'cambi');
  return [count(here, 'confermato', 'confermati'), ...extra, need].join(', ');
}
