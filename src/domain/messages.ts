import { flip, formatLine, needed, placesOf, withThem, type Lineup } from './lineup';
import type { Goal, Match, Role, RosterEntry, Side } from './types';
import { count, fmtDay, fmtTime, joinNames } from '@/lib/format';
import { fmtEuro } from '@/lib/money';

/** Testi pronti per il gruppo: si devono capire anche da chi non ha l'app. */
type Name = (id: string) => string;

const LINE: [Role, string][] = [['POR', 'Porta'], ['DIF', 'Difesa'], ['CEN', 'Centrocampo'], ['ATT', 'Attacco']];

/** Una squadra reparto per reparto, da leggere anche senza vedere il campo. */
function teamText(title: string, l: Lineup, name: Name): string[] {
  const places = placesOf(l.formation);
  const list = (ids: string[]) => ids.map(name).join(', ');
  return [
    title,
    ...[
      ...LINE.map(([role, label]) => [label, list(l.field.filter((id, i): id is string => !!id && places[i].role === role))]),
      ['In panchina', list(l.bench)],
    ].filter((x) => x[1]).map((x) => x.join(': ')),
  ];
}

function lineupText(match: Match, l: Lineup, name: Name): string {
  if (l.rival) {
    return [...teamText(`${match.team_a_name} (${l.formation})`, l, name), '', ...teamText(`${match.team_b_name} (${l.rival.formation})`, flip(l), name)].join('\n');
  }
  return [...teamText(`Formazione ${l.formation}`, l, name), ...(l.others.length ? [`${withThem(match.team_b_name)}: ${l.others.map(name).join(', ')}`] : [])].join('\n');
}

const when = (iso: string) => `${fmtDay(iso).toLowerCase()} alle ${fmtTime(iso)}`;

/**
 * La convocazione per il gruppo. lineup: quella pubblicata, se c'e' gia'.
 * link: apre proprio questa partita; senza un indirizzo per gli inviti non c'e' niente di toccabile da mandare.
 */
export function callMessage(o: { league: string; match: Match; roster: RosterEntry[]; lineup: Lineup | null; name: Name; link: string | null; payLink?: string | null }) {
  const { match: m, roster, name, lineup, link } = o;
  const squad = roster.filter((r) => r.in_squad);
  const missing = needed(m) - squad.length;
  const reply = (what: string) => (link ? `${what} su Ognissanti FC: ${link}` : `${what} nell'app Ognissanti FC.`);
  if (m.date_options) {
    return [
      `${o.league}: quando giochiamo? ${formatLine(m)}, ${m.venue}.`,
      ...m.date_options.map((d) => `- ${when(d)}`),
      reply('Segna le date in cui puoi'),
    ].join('\n');
  }
  return [
    `${o.league}: si gioca ${when(m.starts_at)}, ${m.venue}. ${formatLine(m)}.`,
    m.fee_cents ? `Quota: ${fmtEuro(m.fee_cents)} a testa.${o.payLink ? ` Si paga qui: ${o.payLink}` : ''}` : '',
    missing > 0
      ? `Siamo in ${squad.length}, ${missing === 1 ? 'manca 1' : `mancano ${missing}`}.`
      : lineup ? '' : `Ci siamo: ${squad.map((r) => name(r.member_id)).join(', ')}.`,
    lineup ? `\n${lineupText(m, lineup, name)}\n` : '',
    missing > 0 || !lineup ? reply('Rispondi') : '',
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

export function debtsMessage(league: string, debts: Debt[], name: Name, payLink?: string | null) {
  return [
    `${league}, quote da saldare:`,
    ...debts.map((d) => `${name(d.member_id)} ${fmtEuro(d.cents)} (${count(d.matches, 'partita', 'partite')})`),
    ...(payLink ? [`Si paga qui: ${payLink}`] : []),
  ].join('\n');
}
