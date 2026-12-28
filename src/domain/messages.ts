import { formatLine, perSide, placesOf, withThem, type Lineup } from './lineup';
import type { Goal, Match, Role, RosterEntry, Side } from './types';
import { count, fmtDay, fmtTime, joinNames } from '@/lib/format';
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

/** Chi ha segnato per una squadra, dal piu' prolifico: "Teo 2, Claudio, autogol di Lupo". */
export function scorersOf(goals: Goal[], side: Side, name: Name): string {
  const n = new Map<string, number>();
  for (const g of goals) if (g.team === side && !g.own_goal) n.set(g.scorer_id, (n.get(g.scorer_id) ?? 0) + 1);
  const own = goals.filter((g) => g.team === side && g.own_goal).map((g) => `autogol di ${name(g.scorer_id)}`);
  return [...[...n].sort((a, b) => b[1] - a[1]).map(([id, k]) => (k > 1 ? `${name(id)} ${k}` : name(id))), ...own].join(', ');
}

/** Il promemoria mentre si vota, con i nomi di chi manca. Il risultato va nel gruppo come locandina. */
export function voteMessage(o: { league: string; match: Match; toVote: string[]; name: Name }) {
  const { match: m, toVote, name } = o;
  return [
    `${o.league}, ${fmtDay(m.starts_at).toLowerCase()}`,
    `${m.team_a_name} ${m.score_a}-${m.score_b} ${m.team_b_name}`,
    `Pagelle aperte su Ognissanti FC fino a ${fmtDay(m.voting_closes_at!).toLowerCase()} alle ${fmtTime(m.voting_closes_at!)}. ${toVote.length === 1 ? 'Manca' : 'Mancano'} ${joinNames(toVote.map(name))}.`,
  ].join('\n');
}

export interface Debt { member_id: string; matches: number; cents: number }

export function debtsMessage(league: string, debts: Debt[], name: Name) {
  return [`${league}, quote da saldare:`, ...debts.map((d) => `${name(d.member_id)} ${fmtEuro(d.cents)} (${count(d.matches, 'partita', 'partite')})`)].join('\n');
}
