import type { Award, AwardKind, Stats } from './types';

/**
 * Le carte raccontano dove giochi: dal cemento dell'oratorio allo stadio di notte.
 * Il terreno dipende solo dall'Overall; le carte speciali da fatti verificabili.
 */
export type Surface = 'lavagna' | 'cemento' | 'terra' | 'sintetico' | 'erba' | 'stadio';
export type Special = 'mvp' | 'traguardo' | 'capolista' | 'stagione';
export type CardKind = Surface | Special;

/** Sotto questa soglia l'Overall e' provvisorio (vedi scripts/overall-study.py). */
export const PROVISIONAL_BELOW = 5;

export const CARD_NAME: Record<CardKind, string> = {
  lavagna: 'Lavagna',
  cemento: 'Cemento',
  terra: 'Terra battuta',
  sintetico: 'Sintetico',
  erba: 'Erba vera',
  stadio: 'Stadio',
  mvp: 'Fratino',
  traguardo: 'Traguardo',
  capolista: 'Capolista',
  stagione: 'Bacheca',
};

export const SURFACES: { kind: Surface; from: number }[] = [
  { kind: 'stadio', from: 77 },
  { kind: 'erba', from: 71 },
  { kind: 'sintetico', from: 65 },
  { kind: 'terra', from: 60 },
  { kind: 'cemento', from: 0 },
];

export const CARD_RULE: Record<CardKind, string> = {
  lavagna: `Meno di ${PROVISIONAL_BELOW} partite votate: l'Overall è ancora provvisorio.`,
  cemento: 'Overall sotto 60.',
  terra: 'Overall da 60 a 64.',
  sintetico: 'Overall da 65 a 70.',
  erba: 'Overall da 71 a 76.',
  stadio: 'Overall da 77 in su.',
  mvp: 'MVP dell\'ultima partita votata. Resta fino alla prossima.',
  traguardo: 'Un numero tondo di presenze, gol, assist o MVP raggiunto nell\'ultima partita.',
  capolista: 'Primo per media voto nella stagione in corso, con il minimo di partite richiesto.',
  stagione: 'Un premio vinto in una stagione conclusa.',
};

export const isProvisional = (s: Pick<Stats, 'rated'> | undefined) => (s?.rated ?? 0) < PROVISIONAL_BELOW;

export const roundOverall = (v: number) => Math.round(v);

export function surfaceFor(stats: Pick<Stats, 'overall' | 'rated'> | undefined): Surface {
  if (!stats || stats.overall === null || isProvisional(stats)) return 'lavagna';
  const o = roundOverall(stats.overall);
  return SURFACES.find((s) => o >= s.from)!.kind;
}

/** Quanto manca al terreno successivo, o null se sei gia' allo stadio (o in prova). */
export function nextSurface(overall: number): { kind: Surface; from: number } | null {
  const o = roundOverall(overall);
  return [...SURFACES].reverse().find((s) => s.from > o) ?? null;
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

export const AWARD_ORDER = Object.keys(AWARD_NAME) as AwardKind[];

// ---------------------------------------------------------------- quale carta

export interface CardContext {
  /** Statistiche di carriera nella lega. */
  career: Stats | undefined;
  /** Partite votate nella stagione in corso. */
  seasonRated: number;
  /** MVP dell'ultima partita votata della lega. */
  isLastMvp: boolean;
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

/** Ordine di precedenza: premio di stagione, MVP, traguardo, capolista, terreno. */
export function activeCard(c: CardContext): ActiveCard {
  if (c.career && c.lastSeasonAwards.length && c.seasonRated === 0) {
    const best = AWARD_ORDER.find((k) => c.lastSeasonAwards.includes(k))!;
    return { kind: 'stagione', reason: AWARD_NAME[best] };
  }
  if (c.isLastMvp) return { kind: 'mvp', reason: 'MVP dell\'ultima' };
  if (c.milestone) return { kind: 'traguardo', reason: `${c.milestone.value} ${MILESTONE_LABEL[c.milestone.kind]}` };
  if (c.isLeader) return { kind: 'capolista', reason: 'Primo per media voto' };
  const kind = surfaceFor(c.career);
  const reason = kind === 'lavagna' ? (c.career?.rated ? 'Overall provvisorio' : 'Mai votato') : CARD_NAME[kind];
  return { kind, reason };
}

export const awardsOf = (awards: Award[], memberId: string) =>
  awards.filter((a) => a.member_id === memberId).map((a) => a.kind);
