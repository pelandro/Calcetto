import { fmtAvg } from '@/lib/format';
import type { Stats, Xp } from './types';

/** Da qui partono tutti. I conti li fa il database (private.match_xp): qui si raccontano soltanto. */
export const START_OVERALL = 60;
export const MAX_OVERALL = 99;
export const XP_PER_POINT = 50;

export const overallOf = (s: Pick<Stats, 'overall'> | undefined) => s?.overall ?? START_OVERALL;

/** Il numero che si legge: sale solo quando il punto e' completo, cosi' non anticipa mai la barra. */
export const shownOverall = (v: number) => Math.floor(v + 1e-6);

/** A che punto e' la barra: XP gia' presi e XP che mancano al punto successivo (null se non ce ne sono altri). */
export function progressOf(overall: number): { have: number; missing: number | null; next: number } {
  const whole = shownOverall(overall);
  const have = Math.round((overall - whole) * XP_PER_POINT);
  return whole >= MAX_OVERALL ? { have: XP_PER_POINT, missing: null, next: MAX_OVERALL } : { have, missing: XP_PER_POINT - have, next: whole + 1 };
}

/** "al 73", "all'80". */
export const toOverall = (n: number) => (n >= 80 && n < 90 ? `all'${n}` : `al ${n}`);

export const fmtXp = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} XP`;

/** Le voci di una partita, solo quelle che hanno contato. */
export function xpLines(xp: Xp, rating: number, before: number): { label: string; value: number }[] {
  const lines = [
    { label: `Voto ${fmtAvg(rating)} (livello ${fmtAvg(before / 10)})`, value: xp.vote },
    { label: 'Partita giocata', value: xp.played },
    { label: 'Gol', value: xp.goals },
    { label: 'Assist', value: xp.assists },
    { label: 'Pochi gol subiti', value: xp.defense },
    { label: 'MVP', value: xp.mvp },
    { label: 'Prime partite, vale doppio', value: xp.debut },
    { label: 'Limite per una partita', value: xp.limit },
  ];
  return lines.filter((l, i) => i === 0 || l.value !== 0);
}
