import { describe, expect, it } from 'vitest';
import { activeCard, milestoneJustReached, nextMilestone, nextSurface, surfaceFor, type CardContext } from '@/domain/cards';
import { explainOverall, headToHead, outcome } from '@/domain/explain';
import { callMessage, debtsMessage, resultMessage } from '@/domain/messages';
import { rank, RANKINGS } from '@/domain/rankings';
import { addGoal, assignSide, removeGoal, resultProblem, scoreOf, setAssist, type ResultDraft } from '@/domain/result';
import { balancedSplit, randomSplit, strength, type Candidate } from '@/domain/teams';
import type { Goal, HistoryEntry, Match, Rating, Role, RosterEntry, Side, Stats } from '@/domain/types';
import { isValidVote, voteAt, VOTE_SCALE } from '@/domain/votes';
import { fmtAvg, fmtSigned, formatCode, relativeDay, seasonNameFor, timeLeft } from '@/lib/format';
import { fmtEuro, parseEuro } from '@/lib/money';

const stats = (o: Partial<Stats>): Stats => ({
  member_id: 'x', played: 10, wins: 5, draws: 1, losses: 4, goals: 0, assists: 0, own_goals: 0, mvps: 0, rated: 10,
  avg_rating: 7, last_rating: 7, form_avg: 7, form: [], rating_stddev: 0.4, overall: 70, overall_delta: 0,
  clean_sheets: 0, conceded: 0, roles: {}, ...o,
});
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('voti', () => {
  it('la scala va da 4 a 10 di mezzo in mezzo', () => {
    expect(VOTE_SCALE).toEqual([4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]);
    expect([3.5, 10.5, 6.3].some(isValidVote)).toBe(false);
    expect(VOTE_SCALE.every(isValidVote)).toBe(true);
  });
  it('trascinare oltre i bordi resta nella scala', () => {
    expect([voteAt(-1), voteAt(0), voteAt(0.5), voteAt(1), voteAt(3)]).toEqual([4, 4, 7, 10, 10]);
    for (let i = 0; i <= 100; i++) expect(isValidVote(voteAt(i / 100))).toBe(true);
  });
});

describe('squadre', () => {
  const people = (ov: (number | null)[], roles: Role[] = []): Candidate[] =>
    ov.map((overall, i) => ({ id: `p${i}`, overall, role: roles[i] ?? 'CEN' }));
  const sides = (l: Candidate[], s: Record<string, string>) => [l.filter((c) => s[c.id] === 'A'), l.filter((c) => s[c.id] === 'B')];

  it('equilibra bene per qualsiasi seme e numero di giocatori', () => {
    for (const n of [2, 5, 10, 11, 14, 16, 22]) {
      const r = rng(n);
      const list = people(Array.from({ length: n }, () => 50 + Math.round(r() * 35)));
      const [a, b] = sides(list, balancedSplit(list, r));
      expect(a.length + b.length).toBe(n);
      expect(Math.abs(a.length - b.length)).toBeLessThanOrEqual(1);
      if (n >= 10) expect(Math.abs(strength(a, list)! - strength(b, list)!)).toBeLessThan(2);
    }
  });
  it('separa i due portieri', () => {
    const list = people([80, 79, 60, 61, 70, 72, 65, 66, 74, 58], ['POR', 'POR']);
    for (let s = 1; s < 20; s++) {
      const split = balancedSplit(list, rng(s));
      expect(split.p0).not.toBe(split.p1);
    }
  });
  it('ripremendo propone soluzioni diverse', () => {
    const list = people([70, 71, 69, 68, 72, 70, 66, 74, 65, 75]);
    const r = rng(3);
    expect(new Set(Array.from({ length: 15 }, () => JSON.stringify(balancedSplit(list, r)))).size).toBeGreaterThan(2);
  });
  it('funziona senza nessun Overall e con giocatori mai votati', () => {
    const none = people([null, null, null, null]);
    expect(strength(none, none)).toBeNull();
    expect(sides(none, balancedSplit(none))[0]).toHaveLength(2);
    const mixed = people([80, null, 60, null]);
    expect(strength([mixed[1]], mixed)).toBe(70);
  });
  it('la divisione casuale tiene tutti e pareggia i numeri', () => {
    const list = people(Array(11).fill(70));
    const [a, b] = sides(list, randomSplit(list, rng(5)));
    expect([a.length, b.length].sort()).toEqual([5, 6]);
  });
});

describe('carte', () => {
  const ctx = (o: Partial<CardContext>): CardContext => ({ career: stats({}), seasonRated: 5, isLastMvp: false, isLeader: false, milestone: null, lastSeasonAwards: [], ...o });
  it('il terreno segue l\'Overall mostrato, provvisorio sotto le 5 partite', () => {
    const s = (overall: number | null, rated = 9) => surfaceFor({ overall, rated });
    expect([s(59.4), s(59.5), s(64.4), s(64.5), s(70.6), s(76.5)]).toEqual(['cemento', 'terra', 'terra', 'sintetico', 'erba', 'stadio']);
    expect(s(90, 4)).toBe('lavagna');
    expect(surfaceFor(undefined)).toBe('lavagna');
    expect(nextSurface(63)).toEqual({ kind: 'sintetico', from: 65 });
    expect(nextSurface(80)).toBeNull();
  });
  it('rispetta la precedenza fra carte speciali', () => {
    const all = { isLastMvp: true, isLeader: true, milestone: { kind: 'goals', value: 50 } as const };
    expect(activeCard(ctx({ ...all, seasonRated: 0, lastSeasonAwards: ['most_present', 'top_scorer'] }))).toEqual({ kind: 'stagione', reason: 'Capocannoniere' });
    expect(activeCard(ctx({ ...all, lastSeasonAwards: ['top_scorer'] })).kind).toBe('mvp');
    expect(activeCard(ctx({ ...all, isLastMvp: false }))).toEqual({ kind: 'traguardo', reason: '50 gol' });
    expect(activeCard(ctx({ isLeader: true })).kind).toBe('capolista');
    expect(activeCard(ctx({})).kind).toBe('sintetico');
    expect(activeCard(ctx({ career: undefined })).reason).toBe('Mai votato');
  });
  it('riconosce il traguardo solo nella partita in cui si supera', () => {
    const t = (played: number, goals: number) => ({ played, goals, assists: 0, mvps: 0 });
    expect(milestoneJustReached(t(31, 26), t(1, 2))).toEqual({ kind: 'goals', value: 25 });
    expect(milestoneJustReached(t(31, 26), t(1, 0))).toBeNull();
    expect(nextMilestone(t(9, 23))).toMatchObject({ kind: 'goals', value: 25, missing: 2 });
  });
});

describe('classifiche', () => {
  const def = (k: string) => RANKINGS.find((r) => r.key === k)!;
  it('ex aequo, minimo di partite e zeri', () => {
    const l = [stats({ member_id: 'a', goals: 4 }), stats({ member_id: 'b', goals: 7 }), stats({ member_id: 'c', goals: 4 }), stats({ member_id: 'd' }), stats({ member_id: 'e', goals: 1 })];
    expect(rank(l, def('goals'), 5).map((r) => [r.stats.member_id, r.position])).toEqual([['b', 1], ['a', 2], ['c', 2], ['e', 4]]);
    const m = [stats({ member_id: 'a', avg_rating: 9, rated: 1 }), stats({ member_id: 'b', avg_rating: 7 }), stats({ member_id: 'n', avg_rating: null, rated: 0 })];
    expect(rank(m, def('avg'), 5).map((r) => [r.stats.member_id, r.position])).toEqual([['b', 1], ['a', null]]);
  });
});

describe('inserimento risultato', () => {
  const empty: ResultDraft = { sides: { a: 'A', b: 'A', c: 'B' }, roles: {}, goals: [], unknown: { A: 0, B: 0 } };
  it('gol, autogol, assist, gol senza autore', () => {
    let d = addGoal(empty, 'a', false);
    d = setAssist(d, 0, 'b');
    d = addGoal(d, 'c', true);
    d = { ...d, unknown: { A: 0, B: 1 } };
    expect(scoreOf(d)).toEqual({ A: 2, B: 1 });
    expect(scoreOf(removeGoal(d, 0))).toEqual({ A: 1, B: 1 });
  });
  it('spostare un giocatore trascina i suoi gol e scioglie gli assist impossibili', () => {
    const d = assignSide(setAssist(addGoal(empty, 'a', false), 0, 'b'), 'a', 'B');
    expect(d.goals[0]).toMatchObject({ team: 'B', assist_id: null });
    expect(assignSide(d, 'a', null).goals).toEqual([]);
    expect(resultProblem(assignSide(empty, 'c', null))).not.toBeNull();
    expect(resultProblem(empty)).toBeNull();
  });
});

describe('spiegazioni e formati', () => {
  it('racconta il cambio di Overall', () => {
    expect(explainOverall(7.4, 69, 70.2)).toBe('7,4 è sopra il tuo livello di 6,9: l\'Overall sale di 1,2.');
    expect(explainOverall(6, 70, 69.4)).toBe('6 è sotto il tuo livello di 7: l\'Overall scende di 0,6.');
    expect(explainOverall(7, null, 70)).toContain('parte da 70');
    expect(explainOverall(null, 70, 70)).toContain('non conta');
  });
  it('bilancio fra due giocatori', () => {
    const h = (id: string, team: 'A' | 'B', a: number, b: number, rating: number | null) => ({ match_id: id, team, score_a: a, score_b: b, rating }) as HistoryEntry;
    expect(outcome(h('1', 'B', 1, 3, 7))).toBe('V');
    const r = headToHead([h('1', 'A', 2, 1, 7), h('2', 'A', 0, 1, 6), h('3', 'A', 1, 1, 6)], [h('1', 'A', 2, 1, 8), h('2', 'B', 0, 1, 5)]);
    expect(r).toEqual({ together: { V: 1, N: 0, P: 0 }, against: { V: 0, N: 0, P: 1 }, betterA: 1, betterB: 1 });
  });
  it('formatta in italiano', () => {
    expect([fmtAvg(7.25), fmtAvg(7), fmtSigned(0.42), fmtSigned(-1.25), fmtSigned(0.01), formatCode('ABCD2345')]).toEqual(['7,25', '7', '+0,4', '−1,2', '0', 'ABCD-2345']);
    const now = new Date(2027, 0, 5, 12);
    expect(relativeDay(new Date(2027, 0, 6, 1).toISOString(), now)).toBe('Domani');
    expect(relativeDay(new Date(2027, 0, 7, 20).toISOString(), now)).toBe('Giovedì');
    expect(relativeDay(new Date(2027, 0, 28, 20).toISOString(), now)).toBe('Giovedì 28 gennaio');
    expect(timeLeft(new Date(now.getTime() + 5 * 3600e3).toISOString(), now.getTime())).toBe('5 ore');
    expect([seasonNameFor(new Date(2027, 6, 31)), seasonNameFor(new Date(2027, 7, 1)), seasonNameFor(new Date(2099, 9, 1))]).toEqual(['2026/27', '2027/28', '2099/00']);
  });
});

describe('quote', () => {
  it('capisce gli importi come si scrivono', () => {
    expect(['6', '6,5', '6.50 €', ' 12 ', '', '0'].map(parseEuro)).toEqual([600, 650, 650, 1200, null, null]);
    expect(['sei', '6,555', '-3', '1000', '6,5,0'].map(parseEuro)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
  it('li mostra senza decimali inutili', () => expect([600, 650, 5].map(fmtEuro)).toEqual(['6 €', '6,50 €', '0,05 €']));
});

describe('messaggi per il gruppo', () => {
  const m = { starts_at: '2026-12-31T20:00:00Z', venue: 'Parri', max_players: 4, fee_cents: 600, team_a_name: 'Chiari', team_b_name: 'Scuri', status: 'scheduled', score_a: 3, score_b: 1 } as Match;
  const row = (member_id: string, team: Side | null) => ({ member_id, team, in_squad: true }) as RosterEntry;
  const name = (id: string) => id;
  const base = { league: 'Giovedì', match: m, name, link: 'LINK' };
  it('convocazione: dice quanti mancano e dove rispondere', () => {
    const t = callMessage({ ...base, roster: [row('Ale', null), row('Bea', null), row('Ciro', null)] });
    expect(t).toContain('Siamo in 3 su 4, manca 1.');
    expect(t).toContain('Quota: 6 € a testa.');
    expect(t).toMatch(/LINK$/);
  });
  it('a squadre fatte le elenca e non chiede piu\' di rispondere', () => {
    const t = callMessage({ ...base, roster: [row('Ale', 'A'), row('Bea', 'B'), row('Ciro', 'A'), row('Dino', 'B')] });
    expect(t).toContain('Chiari: Ale, Ciro\nScuri: Bea, Dino');
    expect(t).not.toContain('LINK');
  });
  it('risultato: marcatori, autogol dalla parte giusta e MVP', () => {
    const g = (team: Side, scorer_id: string, own_goal = false) => ({ team, scorer_id, own_goal }) as Goal;
    const goals = [g('A', 'Ale'), g('A', 'Ale'), g('A', 'Bea', true), g('B', 'Dino')];
    const t = resultMessage({ league: 'Giovedì', match: { ...m, status: 'closed' }, goals, ratings: [{ member_id: 'Ale', rating: 8.25, is_mvp: true } as Rating], name });
    expect(t.split('\n').slice(1)).toEqual(['Chiari 3-1 Scuri', 'Gol Chiari: Ale 2, autogol di Bea', 'Gol Scuri: Dino', 'MVP: Ale con 8,25']);
  });
  it('a pagelle aperte non anticipa niente', () => {
    expect(resultMessage({ league: 'G', match: { ...m, status: 'voting' }, goals: [], ratings: [], name })).toMatch(/votate!$/);
  });
  it('conti', () => expect(debtsMessage('G', [{ member_id: 'Teo', matches: 2, cents: 1150 }], name)).toBe('G, quote da saldare:\nTeo 11,50 € (2 partite)'));
});
