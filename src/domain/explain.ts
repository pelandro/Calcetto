import { fmtAvg, fmtVote } from '@/lib/format';
import { ROLES } from './roles';
import type { HistoryEntry, Stats } from './types';

export type Outcome = 'V' | 'N' | 'P';

export function outcome(h: Pick<HistoryEntry, 'team' | 'score_a' | 'score_b'>): Outcome {
  const diff = h.team === 'A' ? h.score_a - h.score_b : h.score_b - h.score_a;
  return diff > 0 ? 'V' : diff < 0 ? 'P' : 'N';
}

export const OUTCOME_NAME: Record<Outcome, string> = { V: 'Vittoria', N: 'Pareggio', P: 'Sconfitta' };

/** Il voto ruolo per ruolo, dal piu' giocato. Vuoto per chi ha sempre giocato nello stesso: e' gia' la sua media. */
export function roleAverages(s: Pick<Stats, 'roles'>) {
  const list = ROLES.flatMap((role) => {
    const r = s.roles[role];
    return r?.played ? [{ role, played: r.played, rated: r.rated, avg: r.avg_rating }] : [];
  }).sort((a, b) => b.played - a.played);
  return list.length > 1 ? list : [];
}

/** Voci del ruolo nel profilo, oltre alla tabella comune. Solo dati davvero registrati. */
export function roleHighlights(role: string, s: Stats): { label: string; value: string }[] {
  const per = (n: number, d: number) => (d ? fmtAvg(n / d) : '–');
  const r = s.roles[role as keyof Stats['roles']];
  // con piu' ruoli le medie stanno tutte insieme, in roleAverages: qui non si ripetono
  const average = (label: string) => (roleAverages(s).length ? [] : [{ label, value: r?.avg_rating ? fmtVote(r.avg_rating) : '–' }]);
  switch (role) {
    case 'POR':
      return [
        { label: 'Presenze in porta', value: String(r?.played ?? 0) },
        ...average('Media voto in porta'),
        { label: 'Porta inviolata', value: String(r?.clean_sheets ?? 0) },
        { label: 'Gol subiti a partita', value: per(r?.conceded ?? 0, r?.played ?? 0) },
        { label: 'Vittorie in porta', value: String(r?.wins ?? 0) },
      ];
    case 'DIF':
      return [
        { label: 'Presenze in difesa', value: String(r?.played ?? 0) },
        ...average('Media voto in difesa'),
        { label: 'Porta inviolata', value: String(r?.clean_sheets ?? 0) },
        { label: 'Gol subiti a partita', value: per(r?.conceded ?? 0, r?.played ?? 0) },
      ];
    case 'CEN':
      return average('Media voto a centrocampo');
    case 'ATT':
      return average('Media voto in attacco');
    default:
      return [
        { label: 'Ruoli ricoperti', value: `${Object.keys(s.roles).length} su 5` },
        { label: 'Costanza (scarto medio)', value: s.rating_stddev !== null ? fmtAvg(s.rating_stddev) : '–' },
      ];
  }
}

/** Bilancio fra due giocatori: insieme e uno contro l'altro. */
export function headToHead(a: HistoryEntry[], b: HistoryEntry[]) {
  const byMatch = new Map(b.map((h) => [h.match_id, h]));
  const together = { V: 0, N: 0, P: 0 };
  const against = { V: 0, N: 0, P: 0 };
  let betterA = 0;
  let betterB = 0;
  for (const h of a) {
    const o = byMatch.get(h.match_id);
    if (!o) continue;
    (h.team === o.team ? together : against)[outcome(h)]++;
    if (h.rating !== null && o.rating !== null && h.rating !== o.rating) {
      if (h.rating > o.rating) betterA++;
      else betterB++;
    }
  }
  return { together, against, betterA, betterB };
}
