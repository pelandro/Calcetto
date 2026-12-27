import type { Attendance } from '@/data/hooks';
import { count } from '@/lib/format';

/** "8 su 10, 1 in forse, 2 posti liberi". La versione breve tace quel che gia' si capisce. */
export function attendanceLine(a: Attendance, max: number, short = false): string {
  const free = max - a.squad.length;
  const parts = [`${a.squad.length} su ${max}`];
  if (a.maybe.length) parts.push(`${a.maybe.length} in forse`);
  if (a.waiting.length) parts.push(`${a.waiting.length} in attesa`);
  if (!short) parts.push(free > 0 ? count(free, 'posto libero', 'posti liberi') : 'al completo');
  return parts.join(', ');
}
