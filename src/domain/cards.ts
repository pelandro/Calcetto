import { count, fmtAvg, fmtVote } from '@/lib/format';
import type { Award, AwardKind, CardStyle, Rating, Stats } from './types';
import { overallOf, shownOverall } from './xp';

/**
 * Ogni carta e' una maglia. Il disegno cresce con l'Overall, dalla tinta unita agli scacchi;
 * le maglie speciali dipendono da fatti verificabili.
 */
export type Level = 'prova' | 'unita' | 'fascia' | 'cerchi' | 'righe' | 'scacchi';
export type Special = 'mvp' | 'porcobaleno' | 'traguardo' | 'capolista' | 'stagione';
export type CardKind = Level | Special;

/** Sotto questa soglia l'Overall e' provvisorio (vedi scripts/overall-study.py). */
export const PROVISIONAL_BELOW = 5;

const CARD_NAME: Record<CardKind, string> = {
  prova: 'Maglia di prova',
  unita: 'Tinta unita',
  fascia: 'Con la fascia',
  cerchi: 'A cerchi',
  righe: 'A righe',
  scacchi: 'A scacchi',
  mvp: 'Fratino',
  porcobaleno: 'Porcobaleno',
  traguardo: 'Traguardo',
  capolista: 'Maglia rosa',
  stagione: 'Bacheca',
};

/** Nello stile Ognissanti la maglia e' sempre quella: a crescere sono le foglie d'oro. */
const CLUB_NAME: Partial<Record<CardKind, string>> = {
  fascia: 'Gessata',
  cerchi: 'Prime foglie',
  righe: 'Fogliame',
  scacchi: 'Fiorita',
  mvp: 'Maglia d\'oro',
};

export const CARD_STYLE: Record<CardStyle, string> = { classic: 'Classica', club: 'Ognissanti' };

export const cardName = (kind: CardKind, style: CardStyle = 'classic') => (style === 'club' && CLUB_NAME[kind]) || CARD_NAME[kind];

export const LEVELS: { kind: Level; from: number }[] = [
  { kind: 'scacchi', from: 82 },
  { kind: 'righe', from: 76 },
  { kind: 'cerchi', from: 70 },
  { kind: 'fascia', from: 64 },
  { kind: 'unita', from: 0 },
];

export const CARD_RULE: Record<CardKind, string> = {
  prova: `Meno di ${PROVISIONAL_BELOW} partite votate: l'Overall è ancora provvisorio.`,
  unita: 'Overall sotto 64.',
  fascia: 'Overall da 64 a 69.',
  cerchi: 'Overall da 70 a 75.',
  righe: 'Overall da 76 a 81.',
  scacchi: 'Overall da 82 in su.',
  mvp: 'MVP dell\'ultima partita votata. Resta fino alla prossima.',
  porcobaleno: 'Il voto più basso dell\'ultima partita votata. Resta fino alla prossima.',
  traguardo: 'Un numero tondo di presenze, gol, assist o MVP raggiunto nell\'ultima partita.',
  capolista: 'Primo per media voto nella stagione in corso, con il minimo di partite richiesto.',
  stagione: 'Un premio vinto in una stagione conclusa.',
};

export const isProvisional = (s: Pick<Stats, 'rated'> | undefined) => (s?.rated ?? 0) < PROVISIONAL_BELOW;

/** Vero per le maglie che dipendono dall'Overall: di quelle basta il disegno, delle altre va detto il motivo. */
export const isLevel = (kind: CardKind) => kind !== 'prova' && LEVELS.some((l) => l.kind === kind);

export function levelFor(stats: Pick<Stats, 'overall' | 'rated'> | undefined): Level {
  if (!stats || isProvisional(stats)) return 'prova';
  const o = shownOverall(overallOf(stats));
  return LEVELS.find((s) => o >= s.from)!.kind;
}

/** La maglia successiva, o null se hai gia' l'ultima. */
export function nextLevel(overall: number): { kind: Level; from: number } | null {
  const o = shownOverall(overall);
  return [...LEVELS].reverse().find((s) => s.from > o) ?? null;
}

// ---------------------------------------------------------------- traguardi

export type MilestoneKind = 'played' | 'goals' | 'assists' | 'mvps';
export interface Milestone {
  kind: MilestoneKind;
  value: number;
}

const STEPS: Record<MilestoneKind, number[]> = {
  played: [10, 25, 50, 100, 150, 200, 300],
  goals: [10, 25, 50, 100, 150, 200, 300],
  assists: [10, 25, 50, 100, 150, 200],
  mvps: [5, 10, 25, 50],
};

export const MILESTONE_LABEL: Record<MilestoneKind, string> = {
  played: 'presenze',
  goals: 'gol',
  assists: 'assist',
  mvps: 'MVP',
};

type Totals = Record<MilestoneKind, number>;

export const milestonesReached = (t: Totals): Milestone[] =>
  (Object.keys(STEPS) as MilestoneKind[]).flatMap((kind) =>
    STEPS[kind].filter((v) => t[kind] >= v).map((value) => ({ kind, value })),
  );

/** Il traguardo piu' alto superato proprio con l'ultima partita. */
export function milestoneJustReached(now: Totals, lastMatch: Totals): Milestone | null {
  const crossed = milestonesReached(now).filter((m) => now[m.kind] - lastMatch[m.kind] < m.value);
  return crossed.sort((a, b) => b.value - a.value)[0] ?? null;
}

export function nextMilestone(t: Totals): (Milestone & { missing: number }) | null {
  const next = (Object.keys(STEPS) as MilestoneKind[]).flatMap((kind) => {
    const value = STEPS[kind].find((v) => v > t[kind]);
    return value ? [{ kind, value, missing: value - t[kind] }] : [];
  });
  // il piu' vicino in proporzione, cosi' "2 gol ai 25" batte "4 presenze alle 10"
  return next.sort((a, b) => a.missing / a.value - b.missing / b.value)[0] ?? null;
}

// ---------------------------------------------------------------- premi

export const AWARD_NAME: Record<AwardKind, string> = {
  best_player: 'Miglior giocatore',
  top_scorer: 'Capocannoniere',
  top_assist: 'Miglior assistman',
  most_mvp: 'Più volte MVP',
  most_present: 'Sempre presente',
  most_consistent: 'Il più costante',
  best_keeper: 'Miglior portiere',
};

export const AWARD_VALUE: Record<AwardKind, (v: number) => string> = {
  best_player: (v) => `Media ${fmtVote(v)}`,
  top_scorer: (v) => `${v} gol`,
  top_assist: (v) => `${v} assist`,
  most_mvp: (v) => (v === 1 ? '1 volta' : `${v} volte`),
  most_present: (v) => count(v, 'partita', 'partite'),
  most_consistent: (v) => `Scarto medio ${fmtAvg(v)}`,
  best_keeper: (v) => `Media ${fmtVote(v)} in porta`,
};

export const AWARD_ORDER = Object.keys(AWARD_NAME) as AwardKind[];

// ---------------------------------------------------------------- quale carta

export interface CardContext {
  /** Statistiche di carriera nella lega. */
  career: Stats | undefined;
  /** Partite votate nella stagione in corso. */
  seasonRated: number;
  /** MVP dell'ultima partita votata della lega. */
  isLastMvp: boolean;
  /** Voto piu' basso dell'ultima partita votata della lega. */
  isLastWorst: boolean;
  isLeader: boolean;
  milestone: Milestone | null;
  /** Premi della stagione archiviata piu' recente. */
  lastSeasonAwards: AwardKind[];
}

export interface ActiveCard {
  kind: CardKind;
  /** Riga breve stampata sulla carta: spiega perche' e' quella. */
  reason: string;
}

/** Ordine di precedenza: premio di stagione, MVP, voto piu' basso, traguardo, capolista, livello. */
export function activeCard(c: CardContext): ActiveCard {
  if (c.career && c.lastSeasonAwards.length && c.seasonRated === 0) {
    const best = AWARD_ORDER.find((k) => c.lastSeasonAwards.includes(k))!;
    return { kind: 'stagione', reason: AWARD_NAME[best] };
  }
  if (c.isLastMvp) return { kind: 'mvp', reason: 'MVP dell\'ultima' };
  if (c.isLastWorst) return { kind: 'porcobaleno', reason: 'Voto più basso' };
  if (c.milestone) return { kind: 'traguardo', reason: `${c.milestone.value} ${MILESTONE_LABEL[c.milestone.kind]}` };
  if (c.isLeader) return { kind: 'capolista', reason: 'Primo per media voto' };
  const kind = levelFor(c.career);
  const reason = kind === 'prova' ? (c.career?.rated ? 'Overall provvisorio' : 'Mai votato') : CARD_NAME[kind];
  return { kind, reason };
}

/** Chi ha preso il voto piu' basso, a pari merito compreso. Nessuno se hanno preso tutti lo stesso. */
export function worstOf(ratings: Pick<Rating, 'member_id' | 'rating'>[]): Set<string> {
  const votes = ratings.flatMap((r) => (r.rating === null ? [] : [r.rating]));
  const low = Math.min(...votes);
  return new Set(low < Math.max(...votes) ? ratings.filter((r) => r.rating === low).map((r) => r.member_id) : []);
}

/** I premi nell'ordine in cui si leggono, con chi li divide. */
export const awardList = (awards: Award[]) =>
  AWARD_ORDER.flatMap((kind) => {
    const list = awards.filter((a) => a.kind === kind);
    return list.length ? [{ kind, who: list.map((a) => a.member_id), value: AWARD_VALUE[kind](Number(list[0].value)) }] : [];
  });

export const awardsOf = (awards: Award[], memberId: string) =>
  awards.filter((a) => a.member_id === memberId).map((a) => a.kind);
