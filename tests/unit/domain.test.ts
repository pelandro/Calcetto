import { describe, expect, it } from 'vitest';
import { activeCard, worstOf, awardList, cardName, milestoneJustReached, nextMilestone, nextLevel, levelFor, type CardContext } from '@/domain/cards';
import { kitFor } from '@/components/card/kits';
import { keysFor } from '@/data/keys';
import { headToHead, outcome, roleAverages, roleHighlights } from '@/domain/explain';
import { fmtXp, overallOf, progressOf, shownOverall, toOverall, xpLines } from '@/domain/xp';
import { rebase, sameFields } from '@/domain/form';
import { callMessage, debtsMessage, scorersOf, voteMessage } from '@/domain/messages';
import { canEditMember, canSeeVotes, permissionsOf, visibilityOf } from '@/domain/permissions';
import { rank, RANKING_GROUPS, RANKINGS } from '@/domain/rankings';
import { autoLineup, currentLineup, enter, formationsFor, move, perSide, placed, placesOf, playedRoles, reconcile, reshape, savedLineup, sidesOf, spotsOf, suggestFormation, type Lineup } from '@/domain/lineup';
import { ageOn, birthText, parseBirth, parseShirt, shirtHolder, tagOf, typeBirth } from '@/domain/person';
import { addGoal, addSolo, leftOut, removeGoal, removeSolo, resultProblem, resultStamp, scoreOf, setAssist, setUnknown, soloIn, soloOf, takenOff, withLineup, type ResultDraft } from '@/domain/result';
import { bestPairs, bondsOf, recordsOf, seasonOf, streaksOf } from '@/domain/team';
import { balancedSplit, randomSplit, strength, type Candidate } from '@/domain/teams';
import type { Goal, HistoryEntry, Match, Partnership, Role, RosterEntry, Side, Stats, TeamBest } from '@/domain/types';
import { venuesOf } from '@/domain/venues';
import { groupVotes, isValidVote, voteAt, VOTE_SCALE } from '@/domain/votes';
import { fmtAvg, formatCode, relativeDay, seasonNameFor, timeLeft } from '@/lib/format';
import { fmtEuro, parseEuro } from '@/lib/money';
import { faceColors, palettes, voteColor } from '@/theme/tokens';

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
  const ctx = (o: Partial<CardContext>): CardContext => ({ career: stats({}), seasonRated: 5, isLastMvp: false, isLastWorst: false, isLeader: false, milestone: null, lastSeasonAwards: [], ...o });
  it('il terreno segue l\'Overall mostrato, provvisorio sotto le 5 partite', () => {
    const s = (overall: number | null, rated = 9) => levelFor({ overall, rated });
    expect([s(63.98), s(64), s(69.98), s(70), s(76), s(82)]).toEqual(['unita', 'fascia', 'fascia', 'cerchi', 'righe', 'scacchi']);
    expect(s(90, 4)).toBe('prova');
    expect(levelFor(undefined)).toBe('prova');
    expect(nextLevel(69.9)).toEqual({ kind: 'cerchi', from: 70 });
    expect(nextLevel(82)).toBeNull();
  });
  it('rispetta la precedenza fra carte speciali', () => {
    const all = { isLastMvp: true, isLeader: true, milestone: { kind: 'goals', value: 50 } as const };
    expect(activeCard(ctx({ ...all, seasonRated: 0, lastSeasonAwards: ['most_present', 'top_scorer'] }))).toEqual({ kind: 'stagione', reason: 'Capocannoniere' });
    expect(activeCard(ctx({ ...all, lastSeasonAwards: ['top_scorer'] })).kind).toBe('mvp');
    expect(activeCard(ctx({ ...all, isLastMvp: false, isLastWorst: true })).kind).toBe('porcobaleno');
    expect(activeCard(ctx({ ...all, isLastMvp: false }))).toEqual({ kind: 'traguardo', reason: '50 gol' });
    expect(activeCard(ctx({ isLeader: true })).kind).toBe('capolista');
    expect(activeCard(ctx({})).kind).toBe('cerchi');
    expect(activeCard(ctx({ career: undefined })).reason).toBe('Mai votato');
  });
  it('il voto piu\' basso: pari merito compreso, nessuno se sono tutti uguali o senza voto', () => {
    const r = (...v: (number | null)[]) => [...worstOf(v.map((rating, i) => ({ member_id: `p${i}`, rating })))];
    expect(r(7, 5.5, null, 6)).toEqual(['p1']);
    expect(r(7, 5, 5)).toEqual(['p1', 'p2']);
    expect([r(6, 6), r(6), r(null, null), r()]).toEqual([[], [], [], []]);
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

describe('classifiche in famiglie', () => {
  it('nessuna resta fuori dai gruppi', () => {
    for (const g of RANKING_GROUPS) expect(RANKINGS.some((r) => r.group === g.value)).toBe(true);
  });
});

describe('modulo aperto mentre qualcun altro salva', () => {
  it('i campi toccati restano, gli altri si aggiornano', () => {
    const before = { venue: 'A', duration: 60, notes: '' };
    const now = { venue: 'B', duration: 90, notes: '' };
    expect(rebase({ venue: 'Mio', duration: 60, notes: 'ciao' }, before, now)).toEqual({ venue: 'Mio', duration: 90, notes: 'ciao' });
    expect(sameFields(before, { ...before })).toBe(true);
    expect(sameFields(before, now)).toBe(false);
  });
  it('i campi usati: uno per nome, dal piu\' recente, con l\'indirizzo piu\' recente', () => {
    const l = [{ venue: 'Sud', address: null }, { venue: 'Nord', address: 'Via 2' }, { venue: 'Nord', address: 'Via vecchia' }, { venue: 'Est', address: null }];
    expect(venuesOf(l)).toEqual([{ venue: 'Sud', address: '' }, { venue: 'Nord', address: 'Via 2' }, { venue: 'Est', address: '' }]);
  });
});

describe('segnali dal vivo', () => {
  const paths = (scope?: string, match?: string) => keysFor('L', scope, match).map((k) => k.join('/'));
  it('i casi frequenti rileggono solo cio\' che e\' cambiato, il resto tutta la lega', () => {
    expect(paths('roster', 'M')).toEqual(['league/L/upcoming-rosters', 'league/L/match/M']);
    expect(paths('ballot', 'M')).toEqual(['league/L/match/M', 'open-ballots']);
    for (const s of ['results', 'voting', 'season', 'matches', 'novita', undefined]) expect(paths(s, 'M')).toContain('league/L');
    expect(paths('roster')).toContain('league/L');
  });
});

describe('colori', () => {
  const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it('voti alti leggibili e diversi dai collegamenti, iniziali leggibili, in chiaro e in scuro', () => {
    for (const mode of ['light', 'dark'] as const) {
      const c = palettes[mode];
      for (const bg of [c.bg, c.surface, c.raised]) expect(contrast(c.good, bg)).toBeGreaterThanOrEqual(4.5);
      expect(voteColor(8, c)).toBe(c.good);
      expect(c.good).not.toBe(c.accentInk);
      for (let i = 0; i < 60; i++) { const [fill, ink] = faceColors(`giocatore-${i}`, mode === 'dark'); expect(contrast(fill, ink)).toBeGreaterThanOrEqual(4.5); }
    }
    expect(faceColors('x', false)).toEqual(faceColors('x', false));
  });
});

describe('media voto per ruolo', () => {
  const role = (played: number, avg_rating: number | null) => ({ played, wins: 0, clean_sheets: 0, conceded: 0, rated: avg_rating === null ? 0 : played, avg_rating });
  it('compare solo con almeno due ruoli, dal piu\' giocato, e non si ripete fra le voci del ruolo', () => {
    const one = stats({ roles: { DIF: role(4, 7) } });
    expect(roleAverages(one)).toEqual([]);
    expect(roleHighlights('DIF', one).some((h) => h.label.startsWith('Media voto'))).toBe(true);
    const two = stats({ roles: { DIF: role(2, 6.5), ATT: role(5, 7.5), POR: role(1, null) } });
    expect(roleAverages(two).map((r) => [r.role, r.played, r.avg])).toEqual([['ATT', 5, 7.5], ['DIF', 2, 6.5], ['POR', 1, null]]);
    expect(roleHighlights('DIF', two).some((h) => h.label.startsWith('Media voto'))).toBe(false);
    expect(roleHighlights('ATT', two)).toEqual([]);
  });
});

describe('numero di maglia', () => {
  const people = [{ id: 'a', shirt_number: 10 }, { id: 'b', shirt_number: null }, { id: 'c', shirt_number: 0 }];
  it('si vede chi ce l\'ha gia\', zero compreso, se stessi esclusi', () => {
    expect([parseShirt(''), parseShirt('0'), parseShirt('07')]).toEqual([null, 0, 7]);
    expect(shirtHolder(people, 10)?.id).toBe('a');
    expect(shirtHolder(people, 0)?.id).toBe('c');
    expect(shirtHolder(people, 10, 'a')).toBeUndefined();
    expect(shirtHolder(people, null)).toBeUndefined();
  });
});

describe('inserimento risultato', () => {
  const empty: ResultDraft = { lineup: { formation: '1-1', field: ['a', 'b', null], bench: [], others: ['c'] }, goals: [], unknown: { A: 0, B: 0 } };
  const put = (d: ResultDraft, id: string, to: 'others' | 'out' | 'bench') => withLineup(d, move(d.lineup, id, to));
  it('gol, autogol, assist, gol senza autore', () => {
    let d = addGoal(empty, 'a', false);
    d = setAssist(d, 0, 'b');
    d = addGoal(d, 'c', true);
    d = { ...d, unknown: { A: 0, B: 1 } };
    expect(scoreOf(d)).toEqual({ A: 2, B: 1 });
    expect(scoreOf(removeGoal(d, 0))).toEqual({ A: 1, B: 1 });
  });
  it('spostare un giocatore trascina i suoi gol e scioglie gli assist impossibili', () => {
    const d = put(setAssist(addGoal(empty, 'a', false), 0, 'b'), 'a', 'others');
    expect(d.goals[0]).toMatchObject({ team: 'B', assist_id: null });
    expect(put(d, 'a', 'out').goals).toEqual([]);
    // degli avversari non serve sapere niente, dei nostri almeno uno
    expect(resultProblem(put(empty, 'c', 'out'))).toBeNull();
    expect(resultProblem(put(put(empty, 'a', 'others'), 'b', 'out'))).not.toBeNull();
  });
  it('assist senza marcatore: il gol si aggiunge solo se manca, e se ne va con l\'assist', () => {
    // 'c' gioca con gli avversari: il loro gol non ha un nome, l'assist si'
    let d = addSolo(empty, 'c');
    expect([scoreOf(d), soloOf(d, 'c'), soloIn(d, 'B')]).toEqual([{ A: 0, B: 1 }, 1, 1]);
    expect(scoreOf(removeSolo(d, 0))).toEqual({ A: 0, B: 0 });
    // con un gol senza nome gia' contato non se ne aggiunge un altro
    d = addSolo(setUnknown(empty, 'B', 2), 'c');
    expect(scoreOf(d)).toEqual({ A: 0, B: 2 });
    expect(scoreOf(removeSolo(d, 0))).toEqual({ A: 0, B: 2 });
    // il conto non scende sotto gli assist; corretto a mano, resta com'e'
    d = setUnknown(addSolo(addSolo(empty, 'a'), 'b'), 'A', 0);
    expect(scoreOf(d).A).toBe(2);
    expect(scoreOf(removeSolo(d, 0)).A).toBe(2);
    // due assist aggiunti e uno tolto: se ne va un gol solo
    expect(scoreOf(removeSolo(addSolo(addSolo(empty, 'a'), 'b'), 0)).A).toBe(1);
  });
  it('gli assist senza marcatore seguono chi cambia squadra, e se ne vanno con chi esce', () => {
    const d = addSolo(empty, 'a');
    const over = put(d, 'a', 'others');
    expect([soloIn(over, 'B'), scoreOf(over)]).toEqual([1, { A: 0, B: 1 }]);
    const out = put(d, 'a', 'out');
    expect([out.solo, scoreOf(out)]).toEqual([[], { A: 0, B: 0 }]);
    // le bozze salvate prima non hanno il campo
    expect(scoreOf(put(empty, 'a', 'others'))).toEqual({ A: 0, B: 0 });
  });
  it('la bozza scade solo se cambia il risultato registrato', () => {
    const p = (member_id: string, team: Side | null, played: boolean) => ({ member_id, team, played, in_squad: true });
    const open = { match: { status: 'scheduled', score_a: null, score_b: null }, goals: [], roster: [p('a', 'A', false)] } as const;
    expect(resultStamp({ ...open, goals: [], roster: [p('a', 'B', false), p('z', null, false)] })).toBe(resultStamp({ ...open, goals: [], roster: [...open.roster] }));
    const done = (score_b: number, extra = false) => resultStamp({ match: { status: 'voting', score_a: 1, score_b }, goals: [], roster: [p('a', 'A', true), ...(extra ? [p('b', 'B', true)] : [])] });
    expect(new Set([done(0), done(1), done(0, true), resultStamp({ ...open, goals: [], roster: [] })]).size).toBe(4);
    expect(done(0)).toBe(done(0));
  });
  it('si accorge di chi e\' confermato senza squadra e di chi viene tolto', () => {
    const roster = [{ member_id: 'a', team: 'A' as const, played: true, in_squad: true }, { member_id: 'enzo', team: null, played: false, in_squad: true }, { member_id: 'via', team: 'B' as const, played: true, in_squad: true }, { member_id: 'attesa', team: null, played: false, in_squad: false }];
    expect(leftOut(empty, roster)).toEqual(['enzo', 'via']);
    expect(takenOff(empty, roster)).toEqual(['via']);
  });
});

describe('spiegazioni e formati', () => {
  it('gli XP: barra, prossimo punto e voci che hanno contato', () => {
    expect([overallOf(undefined), shownOverall(72.98), shownOverall(73)]).toEqual([60, 72, 73]);
    expect(progressOf(72.64)).toEqual({ have: 32, missing: 18, next: 73 });
    expect(progressOf(60)).toEqual({ have: 0, missing: 50, next: 61 });
    expect(progressOf(99).missing).toBeNull();
    expect([toOverall(73), toOverall(80), toOverall(90)]).toEqual(['al 73', 'all\'80', 'al 90']);
    expect([fmtXp(41), fmtXp(-20), fmtXp(0)]).toEqual(['+41 XP', '−20 XP', '0 XP']);
    const xp = { vote: 0, played: 12, goals: 13, assists: 0, defense: 0, mvp: 0, debut: 0, limit: 0, total: 25 };
    expect(xpLines(xp, 7.2, 72).map((l) => [l.label, l.value])).toEqual([['Voto 7,2 (livello 7,2)', 0], ['Partita giocata', 12], ['Gol', 13]]);
  });
  it('bilancio fra due giocatori', () => {
    const h = (id: string, team: 'A' | 'B', a: number, b: number, rating: number | null) => ({ match_id: id, team, score_a: a, score_b: b, rating }) as HistoryEntry;
    expect(outcome(h('1', 'B', 1, 3, 7))).toBe('V');
    const r = headToHead([h('1', 'A', 2, 1, 7), h('2', 'A', 0, 1, 6), h('3', 'A', 1, 1, 6)], [h('1', 'A', 2, 1, 8), h('2', 'B', 0, 1, 5)]);
    expect(r).toEqual({ together: { V: 1, N: 0, P: 0 }, against: { V: 0, N: 0, P: 1 }, betterA: 1, betterB: 1 });
  });
  it('formatta in italiano', () => {
    expect([fmtAvg(7.25), fmtAvg(7), formatCode('ABCD2345')]).toEqual(['7,25', '7', 'ABCD-2345']);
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
  const m = { starts_at: '2026-12-31T20:00:00Z', venue: 'Parri', max_players: 8, fee_cents: 600, team_a_name: 'Noi', team_b_name: 'Bar Sport', status: 'scheduled', score_a: 3, score_b: 1 } as Match;
  const row = (member_id: string, team: Side | null) => ({ member_id, team, in_squad: true }) as RosterEntry;
  const name = (id: string) => id;
  const base = { league: 'Giovedì', match: m, name, link: 'LINK', lineup: null };
  it('convocazione: dice quanti mancano e dove rispondere', () => {
    const t = callMessage({ ...base, roster: [row('Ale', null), row('Bea', null), row('Ciro', null)] });
    expect(t).toContain('Contro Bar Sport, 4 contro 4.');
    expect(t).toContain('Siamo in 3, manca 1.');
    expect(t).toContain('Quota: 6 € a testa.');
    expect(t).toMatch(/LINK$/);
  });
  it('a formazione fatta la elenca per reparto e non chiede piu\' di rispondere', () => {
    const t = callMessage({ ...base, roster: ['Ale', 'Bea', 'Ciro', 'Dino', 'Elio'].map((x) => row(x, 'A')), lineup: { formation: '1-2', field: ['Ale', 'Bea', 'Ciro', null], bench: ['Dino'], others: ['Elio'] } });
    expect(t).toContain('Formazione 1-2\nPorta: Ale\nDifesa: Bea\nAttacco: Ciro\nIn panchina: Dino\nCon Bar Sport: Elio');
    expect(t).not.toContain('LINK');
  });
  it('risultato: marcatori, autogol dalla parte giusta e MVP', () => {
    const g = (team: Side, scorer_id: string, own_goal = false) => ({ team, scorer_id, own_goal }) as Goal;
    const goals = [g('A', 'Ale'), g('A', 'Ale'), g('A', 'Bea', true), g('B', 'Dino')];
    expect([scorersOf(goals, 'A', name), scorersOf(goals, 'B', name), scorersOf([], 'A', name)]).toEqual(['Ale 2, autogol di Bea', 'Dino', '']);
  });
  it('a pagelle aperte non anticipa niente', () => {
    expect(voteMessage({ league: 'G', match: { ...m, status: 'voting', voting_closes_at: '2027-01-11T21:10:00Z' }, toVote: ['Ale', 'Ivo'], name })).toMatch(/Noi 3-1 Bar Sport\nPagelle aperte su Ognissanti FC fino a .* alle \d\d:\d\d\. Mancano Ale e Ivo\.$/);
  });
  it('conti', () => expect(debtsMessage('G', [{ member_id: 'Teo', matches: 2, cents: 1150 }], name)).toBe('G, quote da saldare:\nTeo 11,50 € (2 partite)'));
});

describe('stile della carta', () => {
  it('la classica e\' quella di partenza; lo stile cambia maglia e nome, non il livello', () => {
    expect([cardName('righe'), cardName('righe', 'classic'), cardName('righe', 'club'), cardName('capolista', 'club')]).toEqual([cardName('righe'), cardName('righe'), 'Fogliame', cardName('capolista')]);
    expect(kitFor('righe', 'CEN')).toEqual(kitFor('righe', 'CEN', 'classic'));
    expect(kitFor('righe', 'CEN').leaves).toBeUndefined();
    expect(kitFor('righe', 'POR', 'club').base).not.toBe(kitFor('righe', 'CEN', 'club').base);
  });
  it('premi: nell\'ordine giusto e con chi li divide', () => {
    const a = (kind: 'best_player' | 'top_scorer', member_id: string, value: number) => ({ kind, member_id, value });
    expect(awardList([a('top_scorer', 'x', 9), a('best_player', 'y', 7.5), a('top_scorer', 'z', 9)])).toEqual([
      { kind: 'best_player', who: ['y'], value: 'Media 7,50' }, { kind: 'top_scorer', who: ['x', 'z'], value: '9 gol' }]);
  });
});

describe('la squadra', () => {
  const pair = (a: string, b: string, played: number, wins: number, a_to_b = 0, b_to_a = 0): Partnership => ({ a, b, played, wins, a_to_b, b_to_a });

  it('intese: chi vince di piu\' in proporzione, chi serve e chi e\' servito, da qualunque lato della coppia', () => {
    const all = [pair('ale', 'bea', 10, 5, 1, 4), pair('ale', 'ciro', 4, 3, 3, 0), pair('ale', 'dino', 2, 2, 0, 0), pair('bea', 'ciro', 9, 9, 9, 9)];
    expect(bondsOf(all, 'ale')).toEqual([{ kind: 'wins', mate: 'ciro', wins: 3, played: 4 }, { kind: 'given', mate: 'ciro', count: 3 }, { kind: 'taken', mate: 'bea', count: 4 }]);
    expect(bondsOf([pair('ale', 'bea', 10, 5, 1, 4)], 'bea')).toEqual([{ kind: 'wins', mate: 'ale', wins: 5, played: 10 }, { kind: 'given', mate: 'ale', count: 4 }]);
    expect(bondsOf(all, 'nuovo')).toEqual([]);
    expect(bestPairs(all, 2).map((p) => p.a + p.b)).toEqual(['beaciro', 'alebea']);
  });

  it('serie: un\'assenza ferma le presenze ma non i gol, una partita a secco il contrario', () => {
    const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}T20:00:00Z`;
    const games = [1, 2, 3, 4, 5].map((n) => ({ id: `m${n}`, status: 'closed', starts_at: day(n) }) as Match).concat({ id: 'm6', status: 'scheduled', starts_at: day(6) } as Match, { id: 'm7', status: 'cancelled', starts_at: day(4) } as Match);
    const h = (n: number, goals: number, rating: number | null = 7) => ({ match_id: `m${n}`, season_id: n < 3 ? 's1' : 's2', starts_at: day(n), goals, assists: 1, rating, is_mvp: n === 5 }) as HistoryEntry;
    const list = [h(1, 0), h(2, 1), h(4, 2, 8), h(5, 1, 8)];
    expect(streaksOf(list, games)).toEqual({ present: 2, scoring: 3 });
    expect(streaksOf([], games)).toEqual({ present: 0, scoring: 0 });
    expect(streaksOf(list.slice(0, 3), games).present).toBe(0);
    const s = seasonOf([...list, h(3, 0, null)], 's2');
    expect([s.played, s.goals, s.assists, s.mvps, s.average, s.best?.match_id]).toEqual([3, 3, 3, 1, 8, 'm5']);
    expect(seasonOf(list, 'altra')).toMatchObject({ played: 0, average: null, best: undefined });
  });

  it('record: in ordine, con i pari merito; diviso fra piu\' di tre non e\' un record', () => {
    const r = (kind: TeamBest['kind'], member_id: string | null, value: number) => ({ kind, member_id, match_id: 'm', value }) as TeamBest;
    const rows = [r('goals', 'ale', 3), r('goals', 'bea', 3), r('win', null, 4), ...['a', 'b', 'c', 'd'].map((x) => r('played_streak', x, 5))];
    expect(recordsOf(rows)).toEqual([{ kind: 'win', value: 4, match: 'm', who: [] }, { kind: 'goals', value: 3, match: 'm', who: ['ale', 'bea'] }]);
  });
});

describe('formazione', () => {
  const people: Record<string, { role: Role; second?: Role }> = {
    por: { role: 'POR' }, d1: { role: 'DIF' }, d2: { role: 'DIF' }, d3: { role: 'DIF', second: 'POR' }, c1: { role: 'CEN' }, c2: { role: 'CEN' }, c3: { role: 'CEN', second: 'ATT' },
    a1: { role: 'ATT' }, a2: { role: 'ATT' }, jol: { role: 'JOL' },
  };
  const skills = (id: string) => people[id] ?? { role: 'CEN' as Role };
  const roleOf = (l: Lineup, id: string) => placesOf(l.formation)[l.field.indexOf(id)]?.role;

  it('ogni modulo ha un posto per ciascuno, dentro il campo e mai due nello stesso punto', () => {
    for (let n = 2; n <= 15; n++) {
      const list = formationsFor(n);
      expect(new Set(list).size).toBe(list.length);
      for (const f of list) {
        const p = placesOf(f);
        expect([f, p.length]).toEqual([f, n]);
        expect(p[0].role).toBe('POR');
        expect(new Set(p.map((x) => `${x.x.toFixed(3)},${x.y.toFixed(3)}`)).size).toBe(n);
        expect(p.every((x) => x.x > 0 && x.x < 1 && x.y >= 0 && x.y <= 1)).toBe(true);
        expect(f).toMatch(/^[1-9](-[1-9]){0,4}$/); // la stessa regola del database
      }
    }
    expect([perSide({ max_players: 18 }), perSide({ max_players: 15 })]).toEqual([9, 8]);
  });

  it('mette ognuno nel suo ruolo in qualunque ordine rispondano; in dieci per un nove contro nove uno va in panchina', () => {
    const ids = Object.keys(people);
    for (let s = 1; s < 40; s++) {
      const r = rng(s);
      const order = [...ids].sort(() => r() - 0.5);
      const l = autoLineup(order, '3-3-2', skills);
      expect(l.bench).toHaveLength(1);
      expect(placed(l).sort()).toEqual([...ids].sort());
      // il portiere parte sempre, anche se ha risposto per ultimo
      expect(roleOf(l, 'por')).toBe('POR');
      for (const id of ['d1', 'd2', 'c1', 'c2', 'a1', 'a2']) if (l.field.includes(id)) expect([id, roleOf(l, id)]).toEqual([id, people[id].role]);
    }
  });

  it('senza portiere ci va chi lo fa come secondo ruolo; il primo ad arrivare non finisce in porta', () => {
    expect(roleOf(autoLineup(['a1', 'd1', 'd3', 'c1', 'c2'], '1-2-1', skills), 'd3')).toBe('POR');
    expect(autoLineup(['a1', 'c1'], '1-2-1', skills).field[0]).toBeNull();
  });

  it('propone il modulo che fa giocare piu\' gente nel suo ruolo', () => {
    expect(suggestFormation(['por', 'd1', 'd2', 'd3', 'jol', 'a1', 'c3'], 7, skills)).toBe('3-2-1');
    expect(suggestFormation(['por', 'c1', 'a1', 'a2', 'd1'], 5, skills)).toBe('1-1-2');
    expect(suggestFormation([], 9, skills)).toBe('3-3-2');
  });

  it('scambi, panchina, avversari: nessuno si perde e nessuno si raddoppia', () => {
    const l = autoLineup(Object.keys(people), '3-3-2', skills);
    const [x, y] = [l.field[1]!, l.field[7]!];
    const swapped = move(l, x, 7);
    expect([swapped.field[1], swapped.field[7]]).toEqual([y, x]);
    const sub = move(l, l.bench[0], 4);
    expect([sub.field[4], sub.bench]).toEqual([l.bench[0], [l.field[4]]]);
    expect(move(l, x, 1)).toBe(l);
    const away = move(l, x, 'others');
    expect([away.field[1], sidesOf(away)[x], x in spotsOf(away)]).toEqual([null, 'B', false]);
    expect(enter(away, x, skills).field[1]).toBe(x);
    for (const z of [swapped, sub, away]) expect([...placed(z)].sort()).toEqual(Object.keys(people).sort());
    expect(placed(move(l, x, 'out'))).not.toContain(x);
  });

  it('cambiando modulo restano in campo gli stessi, piu\' o meno dov\'erano', () => {
    const l = autoLineup(Object.keys(people), '3-3-2', skills);
    const next = reshape(l, '4-3-1', skills);
    expect(next.bench).toEqual(l.bench);
    expect([...next.field].sort()).toEqual([...l.field].sort());
    for (const id of ['por', 'd1', 'd2']) if (l.field.includes(id)) expect(roleOf(next, id)).toBe(people[id].role);
  });

  it('chi conferma dopo prende un posto libero o la panchina, chi rinuncia lo lascia, gli altri non si muovono', () => {
    const l: Lineup = { formation: '1-1', field: ['a1', null, 'd1'], bench: [], others: ['c1'] };
    const next = reconcile(l, ['a1', 'd1', 'c1', 'c2', 'c3'], skills);
    expect(next).toMatchObject({ field: ['a1', 'c2', 'd1'], bench: ['c3'], others: ['c1'] });
    expect(reconcile(next, ['d1', 'c2'], skills)).toMatchObject({ field: [null, 'c2', 'd1'], bench: [], others: [] });
    expect(reconcile(next, ['a1', 'd1', 'c1', 'c2', 'c3'], skills)).toBe(next);
  });

  it('la formazione salvata torna uguale; quelle vecchie, senza posti, si dispongono con i ruoli di quel giorno', () => {
    const row = (member_id: string, spot: number | null, team: Side = 'A', played_role: Role | null = null) => ({ member_id, team, spot, played_role });
    const m = { max_players: 6, formation: '2' };
    const l = savedLineup(m, [row('a1', 0), row('d1', 2), row('c1', null), row('c2', null, 'B', 'POR')], skills);
    expect(l).toMatchObject({ formation: '2', field: ['a1', null, 'd1'], bench: ['c1'], others: ['c2'] });
    expect(playedRoles(l, skills)).toEqual({ a1: 'POR', d1: 'CEN', c1: 'CEN', c2: 'POR' });
    const old = savedLineup({ max_players: 6, formation: null }, [row('a1', null, 'A', 'POR'), row('por', null, 'A', 'ATT')], skills);
    expect(old.field[0]).toBe('a1');
    // un modulo di quando si giocava in un altro numero non vale piu'
    expect(formationsFor(5)).toContain(savedLineup({ max_players: 10, formation: '2' }, [row('a1', 0)], skills).formation);
    expect(currentLineup(m, [{ ...row('a1', null), team: null }], skills)).toMatchObject({ published: false, lineup: { others: [] } });
  });
});

describe('dati della carta', () => {
  const now = new Date(2026, 11, 28);
  it('eta\' compiuta, anche il giorno del compleanno', () => {
    expect([ageOn('1998-12-28', now), ageOn('1998-12-29', now), ageOn('1998-01-01', now), ageOn(null, now), ageOn(undefined, now)]).toEqual([28, 27, 28, null, null]);
  });
  it('la data si scrive senza barre e quelle impossibili non passano', () => {
    expect(['0', '04', '0405', '04051998', '04/05/19987'].map(typeBirth)).toEqual(['0', '04', '04/05', '04/05/1998', '04/05/1998']);
    expect(parseBirth('04/05/1998', now)).toBe('1998-05-04');
    expect(birthText('1998-05-04')).toBe('04/05/1998');
    expect(['31/02/1998', '04/05/199', '04/05/2027', '04/13/1998', '04/05/0098'].map((t) => parseBirth(t, now))).toEqual(Array(5).fill(undefined));
    expect(parseBirth('', now)).toBeNull();
  });
  it('sigla scelta o ricavata dal nome', () => expect([tagOf('Nicolò', null), tagOf('Il Diez'), tagOf('Al'), tagOf('Teo', 'T9')]).toEqual(['NIC', 'ILD', 'AL', 'T9']));
});

describe('ruoli e voti leggibili', () => {
  it('ogni ruolo puo\' solo cio\' che gli spetta', () => {
    expect(permissionsOf('admin')).toEqual({ isAdmin: true, canGovern: true, canManage: true });
    expect(permissionsOf('vice')).toEqual({ isAdmin: false, canGovern: true, canManage: true });
    expect(permissionsOf('organizer')).toEqual({ isAdmin: false, canGovern: false, canManage: true });
    expect(permissionsOf('member')).toEqual({ isAdmin: false, canGovern: false, canManage: false });
    const person = (role: 'admin' | 'vice' | 'organizer' | 'member', is_guest = false) => ({ role, is_guest });
    expect(['admin', 'vice', 'organizer', 'member'].map((r) => canEditMember('vice', person(r as 'admin')))).toEqual([false, false, true, true]);
    expect(canEditMember('admin', person('admin'))).toBe(true);
    expect(canEditMember('organizer', person('member'))).toBe(false);
    expect(canEditMember('organizer', person('member', true))).toBe(true);
  });

  it('mostra i voti solo a pagelle uscite e solo a chi puo\'; nel dubbio restano segreti', () => {
    const m = (vote_visibility: Match['vote_visibility'], status: Match['status'] = 'closed') => ({ vote_visibility, status });
    expect(canSeeVotes(m('admins'), true)).toBe(true);
    expect(canSeeVotes(m('admins'), false)).toBe(false);
    expect(canSeeVotes(m('everyone'), false)).toBe(true);
    expect(canSeeVotes(m('everyone', 'voting'), true)).toBe(false);
    expect(canSeeVotes(m('secret'), true)).toBe(false);
    expect(visibilityOf({} as Match)).toBe('secret'); // dati salvati da una versione precedente
  });

  it('raccoglie i voti per chi li ha ricevuti e per chi li ha dati', () => {
    const votes = [{ voter_id: 'a', target_id: 'b', score: 6 }, { voter_id: 'c', target_id: 'b', score: 7 }, { voter_id: 'a', target_id: 'c', score: 8 }];
    expect(groupVotes(votes, 'target', String)).toEqual([{ id: 'c', avg: 8, votes: [{ id: 'a', score: 8 }] }, { id: 'b', avg: 6.5, votes: [{ id: 'c', score: 7 }, { id: 'a', score: 6 }] }]);
    expect(groupVotes(votes, 'voter', String).map((g) => [g.id, g.avg])).toEqual([['a', 7], ['c', 7]]);
  });
});
