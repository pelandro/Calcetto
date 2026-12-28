import type { Goal, Match, Rating, RosterEntry, Side } from './types';
import { count, fmtAvg, fmtDay, fmtTime, joinNames } from '@/lib/format';
import { fmtEuro } from '@/lib/money';

/** Testi pronti per il gruppo: si devono capire anche da chi non ha l'app. */
type Name = (id: string) => string;

const teamOf = (roster: RosterEntry[], s: Side, name: Name) => roster.filter((r) => r.team === s).map((r) => name(r.member_id)).sort((a, b) => a.localeCompare(b, 'it'));

export function callMessage(o: { league: string; match: Match; roster: RosterEntry[]; name: Name; link: string }) {
  const { match: m, roster, name } = o;
  const squad = roster.filter((r) => r.in_squad);
  const missing = m.max_players - squad.length;
  const teams = roster.some((r) => r.team);
  return [
    `${o.league}: si gioca ${fmtDay(m.starts_at).toLowerCase()} alle ${fmtTime(m.starts_at)}, ${m.venue}.`,
    m.fee_cents ? `Quota: ${fmtEuro(m.fee_cents)} a testa.` : '',
    missing > 0
      ? `Siamo in ${squad.length} su ${m.max_players}, ${missing === 1 ? 'manca 1' : `mancano ${missing}`}.`
      : teams ? '' : `Siamo al completo: ${squad.map((r) => name(r.member_id)).join(', ')}.`,
    teams ? `\n${m.team_a_name}: ${teamOf(roster, 'A', name).join(', ')}\n${m.team_b_name}: ${teamOf(roster, 'B', name).join(', ')}\n` : '',
    missing > 0 || !teams ? `Rispondi su Ognissanti FC: ${o.link}` : '',
  ].filter(Boolean).join('\n').trim();
}

export function resultMessage(o: { league: string; match: Match; goals: Goal[]; ratings: Rating[]; name: Name }) {
  const { match: m, goals, ratings, name } = o;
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
    mvps.length ? `MVP: ${joinNames(mvps.map((r) => name(r.member_id)))} con ${fmtAvg(mvps[0].rating!)}` : m.status === 'voting' && 'Pagelle aperte su Ognissanti FC: votate!',
  ].filter(Boolean).join('\n');
}

export interface Debt { member_id: string; matches: number; cents: number }

export function debtsMessage(league: string, debts: Debt[], name: Name) {
  return [`${league}, quote da saldare:`, ...debts.map((d) => `${name(d.member_id)} ${fmtEuro(d.cents)} (${count(d.matches, 'partita', 'partite')})`)].join('\n');
}
