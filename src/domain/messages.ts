import { formatLine, perSide, placesOf, withThem, type Lineup } from './lineup';
import type { Goal, Match, Rating, Role, RosterEntry, Side } from './types';
import { count, fmtAvg, fmtDay, fmtTime, joinNames } from '@/lib/format';
import { fmtEuro } from '@/lib/money';

/** Testi pronti per il gruppo: si devono capire anche da chi non ha l'app. */
type Name = (id: string) => string;

const LINE: [Role, string][] = [['POR', 'Porta'], ['DIF', 'Difesa'], ['CEN', 'Centrocampo'], ['ATT', 'Attacco']];

/** La formazione reparto per reparto, da leggere anche senza vedere il campo. */
function lineupText(l: Lineup, opponent: string, name: Name): string {
  const places = placesOf(l.formation);
  const list = (ids: string[]) => ids.map(name).join(', ');
  return [
    `Formazione ${l.formation}`,
    ...LINE.map(([role, label]) => [label, list(l.field.filter((id, i): id is string => !!id && places[i].role === role))]),
    ['In panchina', list(l.bench)],
    [withThem(opponent), list(l.others)],
  ].filter((x) => typeof x === 'string' || x[1]).map((x) => (typeof x === 'string' ? x : x.join(': '))).join('\n');
}

/** lineup: quella pubblicata, se c'e' gia'. */
export function callMessage(o: { league: string; match: Match; roster: RosterEntry[]; lineup: Lineup | null; name: Name; link: string }) {
  const { match: m, roster, name, lineup } = o;
  const squad = roster.filter((r) => r.in_squad);
  const n = perSide(m);
  const missing = n - squad.length;
  return [
    `${o.league}: si gioca ${fmtDay(m.starts_at).toLowerCase()} alle ${fmtTime(m.starts_at)}, ${m.venue}. ${formatLine(m)}.`,
    m.fee_cents ? `Quota: ${fmtEuro(m.fee_cents)} a testa.` : '',
    missing > 0
      ? `Siamo in ${squad.length}, ${missing === 1 ? 'manca 1' : `mancano ${missing}`}.`
      : lineup ? '' : `Ci siamo: ${squad.map((r) => name(r.member_id)).join(', ')}.`,
    lineup ? `\n${lineupText(lineup, m.team_b_name, name)}\n` : '',
    missing > 0 || !lineup ? `Rispondi su Ognissanti FC: ${o.link}` : '',
  ].filter(Boolean).join('\n').trim();
}

/** toVote: chi non ha ancora dato i voti, per ricordarglielo mentre si vota. */
export function resultMessage(o: { league: string; match: Match; goals: Goal[]; ratings: Rating[]; toVote: string[]; name: Name }) {
  const { match: m, goals, ratings, toVote, name } = o;
  const scorers = (s: Side) => {
    const n = new Map<string, number>();
    for (const g of goals) if (g.team === s && !g.own_goal) n.set(g.scorer_id, (n.get(g.scorer_id) ?? 0) + 1);
    const own = goals.filter((g) => g.team === s && g.own_goal).map((g) => `autogol di ${name(g.scorer_id)}`);
    return [...[...n].sort((a, b) => b[1] - a[1]).map(([id, k]) => (k > 1 ? `${name(id)} ${k}` : name(id))), ...own].join(', ');
  };
  const [a, b] = [scorers('A'), scorers('B')];
  const mvps = ratings.filter((r) => r.is_mvp && r.rating !== null);
  return [
    `${o.league}, ${fmtDay(m.starts_at).toLowerCase()}`,
    `${m.team_a_name} ${m.score_a}-${m.score_b} ${m.team_b_name}`,
    a && `Gol ${m.team_a_name}: ${a}`,
    b && `Gol ${m.team_b_name}: ${b}`,
    mvps.length ? `MVP: ${joinNames(mvps.map((r) => name(r.member_id)))} con ${fmtAvg(mvps[0].rating!)}` : m.status === 'voting' && toVote.length > 0 && `Pagelle aperte su Ognissanti FC fino a ${fmtDay(m.voting_closes_at!).toLowerCase()} alle ${fmtTime(m.voting_closes_at!)}. ${toVote.length === 1 ? 'Manca' : 'Mancano'} i voti di ${joinNames(toVote.map(name))}.`,
  ].filter(Boolean).join('\n');
}

export interface Debt { member_id: string; matches: number; cents: number }

export function debtsMessage(league: string, debts: Debt[], name: Name) {
  return [`${league}, quote da saldare:`, ...debts.map((d) => `${name(d.member_id)} ${fmtEuro(d.cents)} (${count(d.matches, 'partita', 'partite')})`)].join('\n');
}
