import { oursOf, placed, sidesOf, type Lineup } from './lineup';
import type { Goal, Match, RosterEntry, Side } from './types';

export interface DraftGoal {
  team: Side;
  scorer_id: string;
  assist_id: string | null;
  own_goal: boolean;
}

export interface ResultDraft {
  lineup: Lineup;
  goals: DraftGoal[];
  /** Gol di cui nessuno ricorda il marcatore, per squadra. */
  unknown: Record<Side, number>;
  /** Assist per quei gol, uno per voce. Manca nelle bozze salvate da una versione precedente. */
  solo?: SoloAssist[];
}

/** L'assist di un gol senza marcatore: un loro gol, per chi dei nostri gioca con loro, o uno di cui nessuno si ricorda. */
export interface SoloAssist {
  member_id: string;
  /** Il gol l'ha aggiunto lui, perche' non ce n'era uno libero: togliendo l'assist se ne va anche il gol. */
  added: boolean;
}

export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export const scoreOf = (d: ResultDraft): Record<Side, number> => ({
  A: d.goals.filter((g) => g.team === 'A').length + d.unknown.A,
  B: d.goals.filter((g) => g.team === 'B').length + d.unknown.B,
});

export function addGoal(d: ResultDraft, scorer: string, ownGoal: boolean): ResultDraft {
  const side = sidesOf(d.lineup)[scorer];
  if (!side) return d;
  const goal: DraftGoal = { team: ownGoal ? other(side) : side, scorer_id: scorer, assist_id: null, own_goal: ownGoal };
  return { ...d, goals: [...d.goals, goal] };
}

export const setAssist = (d: ResultDraft, index: number, assist: string | null): ResultDraft => ({
  ...d,
  goals: d.goals.map((g, i) => (i === index ? { ...g, assist_id: assist } : g)),
});

export const removeGoal = (d: ResultDraft, index: number): ResultDraft => ({ ...d, goals: d.goals.filter((_, i) => i !== index) });

export const soloOf = (d: ResultDraft, member: string) => (d.solo ?? []).filter((s) => s.member_id === member).length;

/** Gli assist senza marcatore di una squadra: i suoi gol senza nome non possono essere di meno. */
export const soloIn = (d: ResultDraft, side: Side) => {
  const sides = sidesOf(d.lineup);
  return (d.solo ?? []).filter((s) => sides[s.member_id] === side).length;
};

export function addSolo(d: ResultDraft, member: string): ResultDraft {
  const side = sidesOf(d.lineup)[member];
  if (!side) return d;
  const added = soloIn(d, side) >= d.unknown[side];
  return { ...d, solo: [...(d.solo ?? []), { member_id: member, added }], unknown: added ? { ...d.unknown, [side]: d.unknown[side] + 1 } : d.unknown };
}

export function removeSolo(d: ResultDraft, index: number): ResultDraft {
  const sides = sidesOf(d.lineup);
  const gone = d.solo?.[index];
  if (!gone) return d;
  const side = sides[gone.member_id];
  const solo = d.solo!.filter((_, i) => i !== index);
  // se in quella squadra un gol era stato aggiunto da un assist, se ne va con quello tolto
  const flagged = gone.added ? -1 : solo.findIndex((s) => s.added && sides[s.member_id] === side);
  if (!side || (!gone.added && flagged < 0)) return { ...d, solo };
  return {
    ...d,
    solo: solo.map((s, i) => (i === flagged ? { ...s, added: false } : s)),
    unknown: { ...d.unknown, [side]: Math.max(0, d.unknown[side] - 1) },
  };
}

/** Il conto corretto a mano vale cosi' com'e': togliere un assist non lo cambia piu'. */
export function setUnknown(d: ResultDraft, side: Side, n: number): ResultDraft {
  const sides = sidesOf(d.lineup);
  return {
    ...d,
    unknown: { ...d.unknown, [side]: Math.max(soloIn(d, side), n) },
    solo: d.solo?.map((s) => (sides[s.member_id] === side ? { ...s, added: false } : s)),
  };
}

/**
 * Cambia chi ha giocato e dove. I gol gia' inseriti restano coerenti: seguono il marcatore
 * nella nuova squadra, e perdono l'assist se i due non giocano piu' insieme.
 * Gli assist senza marcatore seguono chi li ha fatti.
 */
export function withLineup(d: ResultDraft, lineup: Lineup): ResultDraft {
  const sides = sidesOf(lineup);
  const goals = d.goals.flatMap((g) => {
    const s = sides[g.scorer_id];
    if (!s) return [];
    const team = g.own_goal ? other(s) : s;
    const assist_id = g.assist_id && sides[g.assist_id] === team ? g.assist_id : null;
    return [{ ...g, team, assist_id }];
  });
  const before = sidesOf(d.lineup);
  const moved = (d.solo ?? []).filter((s) => before[s.member_id] !== sides[s.member_id]);
  let old = d;
  for (const m of moved) old = removeSolo(old, old.solo!.findIndex((s) => s.member_id === m.member_id));
  let next: ResultDraft = { ...d, lineup, goals, unknown: old.unknown, solo: old.solo };
  for (const m of moved) next = addSolo(next, m.member_id);
  return next;
}

/** Degli avversari non serve sapere niente: bastano i nostri. Fra di noi servono tutte e due le squadre. */
export const resultProblem = (d: ResultDraft): string | null =>
  d.lineup.rival ? (oursOf(d.lineup).length && d.lineup.others.length ? null : 'Servono giocatori in tutte e due le squadre.')
    : oursOf(d.lineup).length ? null : 'Metti almeno uno dei nostri.';

type Recorded = { match: Pick<Match, 'status' | 'score_a' | 'score_b'>; goals: Pick<Goal, 'team' | 'scorer_id' | 'assist_id' | 'own_goal'>[]; roster: Pick<RosterEntry, 'member_id' | 'team' | 'played' | 'in_squad' | 'extra_assists'>[] };

/**
 * Impronta del risultato da cui e' partita una bozza. Cambia solo se qualcuno registra o corregge il risultato:
 * una quota aggiunta o un orario spostato non devono buttare via mezz'ora di gol inseriti.
 */
export function resultStamp({ match: m, goals, roster }: Recorded): string {
  if (m.score_a === null) return 'nuovo';
  return JSON.stringify([
    m.score_a, m.score_b,
    goals.map((g) => [g.team, g.scorer_id, g.assist_id, g.own_goal]),
    roster.filter((r) => r.played).map((r) => `${r.member_id}${r.team}${r.extra_assists || ''}`).sort(),
  ]);
}

/** Confermati con un posto che nella bozza non giocano: di solito ripescati dopo aver fatto le squadre. */
export const leftOut = (d: ResultDraft, roster: Recorded['roster']) => roster.filter((r) => r.in_squad && !placed(d.lineup).includes(r.member_id)).map((r) => r.member_id);

/** Chi risultava in campo e con la correzione non c'e' piu'. */
export const takenOff = (d: ResultDraft, roster: Recorded['roster']) => roster.filter((r) => r.played && !placed(d.lineup).includes(r.member_id)).map((r) => r.member_id);
