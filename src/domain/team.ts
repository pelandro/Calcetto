import type { HistoryEntry, Match, Partnership, RecordKind, TeamBest } from './types';

/** Sotto queste partite insieme una percentuale di vittorie non dice niente. */
const TOGETHER = 3;
/** Un assist solo e' un caso. */
const PASSES = 2;

const rate = (p: { wins: number; played: number }) => p.wins / p.played;

export type Bond = { kind: 'wins'; mate: string; wins: number; played: number } | { kind: 'given' | 'taken'; mate: string; count: number };

/** Le intese di un giocatore: con chi vince di piu', chi serve, chi lo serve. Al massimo tre, e solo se dicono qualcosa. */
export function bondsOf(all: Partnership[], id: string): Bond[] {
  const mates = all.filter((p) => p.a === id || p.b === id).map((p) =>
    p.a === id
      ? { mate: p.b, played: p.played, wins: p.wins, given: p.a_to_b, taken: p.b_to_a }
      : { mate: p.a, played: p.played, wins: p.wins, given: p.b_to_a, taken: p.a_to_b });
  const winner = mates.filter((m) => m.played >= TOGETHER && m.wins > 0).sort((x, y) => rate(y) - rate(x) || y.played - x.played)[0];
  const most = (kind: 'given' | 'taken'): Bond[] => {
    const m = mates.filter((x) => x[kind] >= PASSES).sort((x, y) => y[kind] - x[kind] || x.played - y.played)[0];
    return m ? [{ kind, mate: m.mate, count: m[kind] }] : [];
  };
  return [...(winner ? [{ kind: 'wins' as const, mate: winner.mate, wins: winner.wins, played: winner.played }] : []), ...most('given'), ...most('taken')];
}

/** Le coppie che hanno vinto di piu' insieme; a pari vittorie, chi ci ha messo meno partite. */
export const bestPairs = (all: Partnership[], n: number) =>
  all.filter((p) => p.played >= TOGETHER && p.wins > 0).sort((x, y) => y.wins - x.wins || x.played - y.played).slice(0, n);

/** Le serie ancora aperte di un giocatore. Le partite della lega servono a sapere quando e' mancato. */
export function streaksOf(history: HistoryEntry[], matches: Pick<Match, 'id' | 'status' | 'starts_at'>[]) {
  const mine = new Map(history.map((h) => [h.match_id, h]));
  const played = matches.filter((m) => m.status === 'closed' || m.status === 'voting').sort((x, y) => y.starts_at.localeCompare(x.starts_at));
  const recent = [...history].sort((x, y) => y.starts_at.localeCompare(x.starts_at));
  const run = <T,>(list: T[], ok: (x: T) => boolean) => { const i = list.findIndex((x) => !ok(x)); return i < 0 ? list.length : i; };
  return { present: run(played, (m) => mine.has(m.id)), scoring: run(recent, (h) => h.goals > 0) };
}

const KINDS: RecordKind[] = ['win', 'win_streak', 'goals', 'rating', 'played_streak', 'goal_streak'];
/** Un record diviso fra tanti non e' di nessuno. */
const SHARED = 3;

/** I record in ordine, con chi li detiene a pari merito. */
export const recordsOf = (rows: TeamBest[]) =>
  KINDS.flatMap((kind) => {
    const list = rows.filter((r) => r.kind === kind);
    return list.length && list.length <= SHARED ? [{ kind, value: Number(list[0].value), match: list[0].match_id, who: list.flatMap((r) => r.member_id ?? []) }] : [];
  });

/** I numeri di un giocatore in una stagione, e la sua pagella migliore: a pari voto la piu' recente. */
export function seasonOf(history: HistoryEntry[], season: string) {
  const list = history.filter((h) => h.season_id === season);
  const rated = list.filter((h) => h.rating !== null);
  const sum = (f: (h: HistoryEntry) => number) => list.reduce((a, h) => a + f(h), 0);
  return {
    played: list.length,
    goals: sum((h) => h.goals),
    assists: sum((h) => h.assists),
    mvps: sum((h) => Number(h.is_mvp)),
    average: rated.length ? rated.reduce((a, h) => a + h.rating!, 0) / rated.length : null,
    best: [...rated].sort((a, b) => b.rating! - a.rating! || b.starts_at.localeCompare(a.starts_at))[0] as HistoryEntry | undefined,
  };
}
