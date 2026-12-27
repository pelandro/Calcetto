import { fmtAvg, fmtSigned } from '@/lib/format';
import { roundOverall } from './cards';
import type { HistoryEntry, Stats } from './types';

export type Outcome = 'V' | 'N' | 'P';

export function outcome(h: Pick<HistoryEntry, 'team' | 'score_a' | 'score_b'>): Outcome {
  const diff = h.team === 'A' ? h.score_a - h.score_b : h.score_b - h.score_a;
  return diff > 0 ? 'V' : diff < 0 ? 'P' : 'N';
}

export const OUTCOME_NAME: Record<Outcome, string> = { V: 'Vittoria', N: 'Pareggio', P: 'Sconfitta' };

/** Perche' l'Overall e' cambiato, in una frase. La media "pesata" e' l'Overall diviso dieci. */
export function explainOverall(rating: number | null, before: number | null, after: number | null): string {
  if (rating === null) return 'Troppi pochi voti: questa partita non conta per l\'Overall.';
  if (after === null) return '';
  if (before === null) return `Primo voto ricevuto: ${fmtAvg(rating)}. Il tuo Overall parte da ${roundOverall(after)}.`;
  const level = before / 10;
  const delta = after - before;
  if (Math.abs(delta) < 0.05) return `${fmtAvg(rating)} è in linea con il tuo livello: l'Overall non si muove.`;
  return delta > 0
    ? `${fmtAvg(rating)} è sopra il tuo livello di ${fmtAvg(level)}: l'Overall sale di ${fmtSigned(delta).slice(1)}.`
    : `${fmtAvg(rating)} è sotto il tuo livello di ${fmtAvg(level)}: l'Overall scende di ${fmtSigned(delta).slice(1)}.`;
}

/** Voci mostrate per prime nel profilo, diverse per ruolo. Solo dati davvero registrati. */
export function roleHighlights(role: string, s: Stats): { label: string; value: string }[] {
  const per = (n: number, d: number) => (d ? fmtAvg(n / d) : '–');
  const r = s.roles[role as keyof Stats['roles']];
  const contributions = { label: 'Gol + assist a partita', value: per(s.goals + s.assists, s.played) };
  switch (role) {
    case 'POR':
      return [
        { label: 'Presenze in porta', value: String(r?.played ?? 0) },
        { label: 'Media voto in porta', value: r?.avg_rating ? fmtAvg(r.avg_rating) : '–' },
        { label: 'Porta inviolata', value: String(r?.clean_sheets ?? 0) },
        { label: 'Gol subiti a partita', value: per(r?.conceded ?? 0, r?.played ?? 0) },
        { label: 'Vittorie in porta', value: String(r?.wins ?? 0) },
      ];
    case 'DIF':
      return [
        { label: 'Presenze in difesa', value: String(r?.played ?? 0) },
        { label: 'Media voto in difesa', value: r?.avg_rating ? fmtAvg(r.avg_rating) : '–' },
        { label: 'Porta inviolata', value: String(r?.clean_sheets ?? 0) },
        { label: 'Gol subiti a partita', value: per(r?.conceded ?? 0, r?.played ?? 0) },
        contributions,
      ];
    case 'CEN':
      return [
        contributions,
        { label: 'Assist a partita', value: per(s.assists, s.played) },
        { label: 'Gol a partita', value: per(s.goals, s.played) },
        { label: 'Media voto a centrocampo', value: r?.avg_rating ? fmtAvg(r.avg_rating) : '–' },
      ];
    case 'ATT':
      return [
        { label: 'Gol a partita', value: per(s.goals, s.played) },
        { label: 'Assist a partita', value: per(s.assists, s.played) },
        contributions,
        { label: 'Media voto in attacco', value: r?.avg_rating ? fmtAvg(r.avg_rating) : '–' },
      ];
    default:
      return [
        { label: 'Ruoli ricoperti', value: `${Object.keys(s.roles).length} su 5` },
        contributions,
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
