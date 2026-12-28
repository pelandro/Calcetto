import { roundOverall } from './cards';
import { fmtAvg, fmtFixed } from '@/lib/format';
import type { Stats } from './types';

/** Nove classifiche in fila non si trovano: tre famiglie, due tocchi al massimo. */
export type RankingGroup = 'votes' | 'goals' | 'matches';
export const RANKING_GROUPS: { value: RankingGroup; label: string }[] = [{ value: 'votes', label: 'Voti' }, { value: 'goals', label: 'Gol' }, { value: 'matches', label: 'Partite' }];

export type RankingKey = 'overall' | 'avg' | 'form' | 'goals' | 'assists' | 'contrib' | 'mvps' | 'played' | 'wins';

export interface RankingDef {
  key: RankingKey;
  label: string;
  group: RankingGroup;
  /** Classifiche basate sui voti: serve il minimo di partite votate. */
  needsMinimum: boolean;
  value: (s: Stats) => number | null;
  format: (v: number) => string;
  detail: (s: Stats) => string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const perMatch = (n: number, s: Stats) => `${fmtAvg(n / s.played)} a partita`;

export const RANKINGS: RankingDef[] = [
  { key: 'overall', label: 'Overall', group: 'votes', needsMinimum: true, value: (s) => s.overall, format: (v) => String(roundOverall(v)), detail: (s) => plural(s.rated, 'partita votata', 'partite votate') },
  { key: 'avg', label: 'Media voto', group: 'votes', needsMinimum: true, value: (s) => s.avg_rating, format: (v) => fmtFixed(v), detail: (s) => plural(s.rated, 'partita votata', 'partite votate') },
  { key: 'form', label: 'Forma', group: 'votes', needsMinimum: true, value: (s) => s.form_avg, format: (v) => fmtFixed(v), detail: () => 'Media delle ultime 5' },
  { key: 'mvps', label: 'MVP', group: 'votes', needsMinimum: false, value: (s) => s.mvps, format: String, detail: (s) => plural(s.played, 'partita', 'partite') },
  { key: 'goals', label: 'Gol', group: 'goals', needsMinimum: false, value: (s) => s.goals, format: String, detail: (s) => perMatch(s.goals, s) },
  { key: 'assists', label: 'Assist', group: 'goals', needsMinimum: false, value: (s) => s.assists, format: String, detail: (s) => perMatch(s.assists, s) },
  { key: 'contrib', label: 'Gol + assist', group: 'goals', needsMinimum: false, value: (s) => s.goals + s.assists, format: String, detail: (s) => `${s.goals} gol, ${s.assists} assist` },
  { key: 'played', label: 'Presenze', group: 'matches', needsMinimum: false, value: (s) => s.played, format: String, detail: (s) => `${s.wins} vinte, ${s.draws} pari, ${s.losses} perse` },
  { key: 'wins', label: 'Vittorie', group: 'matches', needsMinimum: false, value: (s) => s.wins, format: String, detail: (s) => `${Math.round((100 * s.wins) / s.played)}% delle partite` },
];

/** In una stagione l'Overall conta solo quelle partite: con lo stesso nome sembrerebbe un errore, perche' sulla carta il numero e' un altro. */
export const rankingLabel = (r: RankingDef, career: boolean) => (r.key === 'overall' && !career ? 'Overall stagione' : r.label);

export interface RankedRow {
  stats: Stats;
  value: number;
  /** Posizione con pari merito (1, 1, 3). null = fuori classifica per poche partite. */
  position: number | null;
}

export function rank(stats: Stats[], def: RankingDef, minMatches: number): RankedRow[] {
  const rows = stats.flatMap((s) => {
    const value = def.value(s);
    // chi e' a zero gol non e' "ultimo marcatore": semplicemente non e' in graduatoria
    if (value === null || (!def.needsMinimum && value === 0)) return [];
    return [{ stats: s, value, official: !def.needsMinimum || s.rated >= minMatches }];
  });
  const byValue = (a: { value: number; stats: Stats }, b: { value: number; stats: Stats }) =>
    b.value - a.value || b.stats.played - a.stats.played;
  const official = rows.filter((r) => r.official).sort(byValue);
  const shown = (v: number) => def.format(v);
  let position = 0;
  const ranked: RankedRow[] = official.map((r, i) => {
    if (i === 0 || shown(r.value) !== shown(official[i - 1].value)) position = i + 1;
    return { stats: r.stats, value: r.value, position };
  });
  return [...ranked, ...rows.filter((r) => !r.official).sort(byValue).map((r) => ({ stats: r.stats, value: r.value, position: null }))];
}
