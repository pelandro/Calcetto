import { OPPONENT } from './lineup';
import type { Match } from './types';

/** Lo stesso avversario scritto in modi diversi e' uno solo: "bar sport " e "Bar Sport". */
export const rivalKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');

type Game = Pick<Match, 'status' | 'team_b_name' | 'score_a' | 'score_b' | 'starts_at' | 'internal'>;

/** Contro qualcuno che ha un nome: le partite fra di noi e quelle senza avversario scritto non contano. */
const against = (m: Game) => !m.internal && m.team_b_name !== OPPONENT && m.status !== 'cancelled';

export interface RivalRecord {
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** L'ultima volta. */
  last: string;
}

/** Il bilancio contro ogni avversario, dal piu' affrontato. Il nome e' quello scritto l'ultima volta. */
export function rivalRecords(matches: Game[]): RivalRecord[] {
  const by = new Map<string, RivalRecord>();
  const played = matches.filter((m) => against(m) && m.status !== 'scheduled' && m.score_a !== null && m.score_b !== null);
  for (const m of [...played].sort((a, b) => b.starts_at.localeCompare(a.starts_at))) {
    const key = rivalKey(m.team_b_name);
    const r = by.get(key) ?? { name: m.team_b_name, played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, last: m.starts_at };
    r.played++;
    if (m.score_a! > m.score_b!) r.wins++;
    else if (m.score_a! < m.score_b!) r.losses++;
    else r.draws++;
    r.goalsFor += m.score_a!;
    r.goalsAgainst += m.score_b!;
    by.set(key, r);
  }
  return [...by.values()].sort((a, b) => b.played - a.played || b.last.localeCompare(a.last));
}

export const recordAgainst = (matches: Game[], name: string) => rivalRecords(matches).find((r) => rivalKey(r.name) === rivalKey(name));

/** "2 vinte, 1 pari, 3 perse" */
export const balanceLine = (r: Pick<RivalRecord, 'wins' | 'draws' | 'losses'>) =>
  `${r.wins} ${r.wins === 1 ? 'vinta' : 'vinte'}, ${r.draws} pari, ${r.losses} ${r.losses === 1 ? 'persa' : 'perse'}`;

/** I nomi gia' usati, dal piu' recente: da proporre a chi scrive l'avversario. */
export function rivalNames(matches: Game[], limit = 6): string[] {
  const seen = new Map<string, string>();
  for (const m of [...matches].sort((a, b) => b.starts_at.localeCompare(a.starts_at))) {
    if (against(m) && !seen.has(rivalKey(m.team_b_name))) seen.set(rivalKey(m.team_b_name), m.team_b_name);
  }
  return [...seen.values()].slice(0, limit);
}
