import { describe, expect, it } from 'vitest';
import { changeSide, flip, needed, oursOf, pairLineup, placed, reconcile, type Lineup } from '@/domain/lineup';
import { callMessage } from '@/domain/messages';
import { balanceLine, recordAgainst, rivalNames, rivalRecords } from '@/domain/opponents';
import { resultProblem, type ResultDraft } from '@/domain/result';
import { balancedSplit, type Candidate, type Split } from '@/domain/teams';
import { nextFreeWeek, usualMatch } from '@/domain/template';
import type { Match, Role, RosterEntry } from '@/domain/types';
import { fmtVote } from '@/lib/format';

const roles: Record<string, Role> = { p1: 'POR', p2: 'POR', d1: 'DIF', d2: 'DIF', c1: 'CEN', c2: 'CEN', a1: 'ATT', a2: 'ATT' };
const skills = (id: string) => ({ role: roles[id] ?? ('CEN' as Role) });
const everyone = (l: Lineup) => placed(l).sort();

describe('fra di noi', () => {
  const l = pairLineup(['p1', 'd1', 'c1', 'a1'], ['p2', 'd2', 'c2', 'a2'], 4, skills);

  it('servono tutti i posti, non solo una meta\'', () => {
    expect([needed({ max_players: 10, internal: true }), needed({ max_players: 10, internal: false })]).toEqual([10, 5]);
  });
  it('due formazioni, ognuna col suo portiere in porta', () => {
    expect(l.field[0]).toBe('p1');
    expect(l.rival!.field[0]).toBe('p2');
    expect([...l.others].sort()).toEqual(['a2', 'c2', 'd2', 'p2']);
  });
  it('girata due volte torna com\'era, e girata mostra l\'altra squadra', () => {
    expect(flip(l).field).toEqual(l.rival!.field);
    const twice = flip(flip(l));
    expect([twice.field, twice.formation, twice.rival, [...twice.others].sort()]).toEqual([l.field, l.formation, l.rival, [...l.others].sort()]);
  });
  it('passare di la\' non perde nessuno e non lascia doppioni', () => {
    const moved = changeSide(l, 'd1', skills);
    expect(everyone(moved)).toEqual(everyone(l));
    expect(oursOf(moved)).not.toContain('d1');
    expect(moved.rival!.field.concat(moved.others)).toContain('d1');
    expect(new Set(placed(moved)).size).toBe(placed(moved).length);
  });
  it('chi conferma dopo va dove si e\' in meno, chi si ritira esce da qualunque parte', () => {
    const short = reconcile(l, ['p1', 'd1', 'c1', 'a1', 'p2', 'd2'], skills);
    expect([oursOf(short).length, short.others.length]).toEqual([4, 2]);
    const back = reconcile(short, ['p1', 'd1', 'c1', 'a1', 'p2', 'd2', 'c2'], skills);
    expect([oursOf(back).length, back.others.length]).toEqual([4, 3]);
    expect(back.rival!.field).toContain('c2');
  });
  it('a parita\' di equilibrio cambia i compagni rispetto all\'ultima volta', () => {
    const list: Candidate[] = Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, overall: 70, role: 'CEN' }));
    const last: Split = Object.fromEntries(list.map((c, i) => [c.id, i < 5 ? 'A' : 'B']));
    for (let seed = 1; seed < 15; seed++) {
      let n = seed;
      const split = balancedSplit(list, () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646, last);
      // con due gruppi da 5 il massimo ricambio lascia 2 o 3 dei vecchi compagni per parte
      const kept = list.slice(0, 5).filter((c) => split[c.id] === 'A').length;
      expect([2, 3]).toContain(kept);
    }
  });
  it('un risultato fra di noi vuole gente da tutte e due le parti', () => {
    const d: ResultDraft = { lineup: { ...l, others: [], rival: { formation: '1-2', field: [null, null, null, null] } }, goals: [], unknown: { A: 1, B: 0 } } as unknown as ResultDraft;
    expect(resultProblem(d)).toBe('Servono giocatori in tutte e due le squadre.');
  });
});

describe('contro chi', () => {
  const game = (team_b_name: string, score_a: number | null, score_b: number | null, day: number, o: Partial<Match> = {}) =>
    ({ team_b_name, score_a, score_b, starts_at: `2026-0${day}-01T20:00:00Z`, status: 'closed', internal: false, ...o }) as Match;
  const games = [
    game('Bar Sport', 5, 3, 1), game(' bar  sport', 2, 2, 2), game('Bar Sport', 1, 4, 3), game('Longobarda', 3, 0, 4),
    game('Avversari', 9, 0, 5), game('Scuri', 4, 4, 6, { internal: true }), game('Longobarda', null, null, 7, { status: 'scheduled' }), game('Atletico', 1, 0, 8, { status: 'cancelled' }),
  ];

  it('somma le partite dello stesso avversario comunque sia scritto', () => {
    const [bar, longobarda, ...rest] = rivalRecords(games);
    expect([bar.name, bar.played, bar.wins, bar.draws, bar.losses, bar.goalsFor, bar.goalsAgainst]).toEqual(['Bar Sport', 3, 1, 1, 1, 8, 9]);
    expect([longobarda.name, longobarda.played]).toEqual(['Longobarda', 1]);
    expect(rest).toEqual([]); // senza nome, fra di noi e annullate non contano
    expect(balanceLine(bar)).toBe('1 vinta, 1 pari, 1 persa');
    expect(recordAgainst(games, 'BAR SPORT ')?.played).toBe(3);
  });
  it('propone i nomi usati, dal piu\' recente, una volta sola', () => {
    expect(rivalNames(games)).toEqual(['Longobarda', 'Bar Sport']);
  });
});

describe('la prossima partita', () => {
  const at = (iso: string, venue: string, o: Partial<Match> = {}) => ({ starts_at: iso, venue, max_players: 10, status: 'closed', internal: false, ...o }) as Match;

  it('copia quella di sempre, non il recupero ne\' l\'annullata', () => {
    const usual = usualMatch([
      at('2026-05-28T19:00:00Z', 'Altrove', { status: 'cancelled' }), at('2026-05-23T15:00:00Z', 'Recupero'),
      at('2026-05-21T19:00:00Z', 'Parri'), at('2026-05-14T19:00:00Z', 'Parri'), at('2026-05-07T19:00:00Z', 'Parri'),
    ]);
    expect([usual?.venue, usual?.starts_at]).toEqual(['Parri', '2026-05-21T19:00:00Z']);
    expect(usualMatch([])).toBeUndefined();
  });
  it('e\' il primo stesso giorno che deve venire e non e\' gia\' preso', () => {
    const next = nextFreeWeek(new Date('2026-05-21T19:00:00Z'), ['2026-06-04T19:00:00Z'], Date.parse('2026-05-29T10:00:00Z'));
    expect(next.toISOString()).toBe('2026-06-11T19:00:00.000Z');
  });
});

describe('messaggi', () => {
  const m = { starts_at: '2026-12-31T20:00:00Z', venue: 'Parri', max_players: 8, fee_cents: 600, team_a_name: 'Chiari', team_b_name: 'Scuri', internal: true, status: 'scheduled' } as Match;
  const row = (member_id: string) => ({ member_id, team: null, in_squad: true }) as RosterEntry;
  const base = { league: 'Giovedì', match: m, name: (x: string) => x, lineup: null };

  it('fra di noi conta tutti i posti, con il link per pagare', () => {
    const t = callMessage({ ...base, roster: ['a', 'b', 'c'].map(row), link: 'LINK', payLink: 'PAGA' });
    expect(t).toContain('Fra di noi, 4 contro 4.');
    expect(t).toContain('Siamo in 3, mancano 5.');
    expect(t).toContain('Si paga qui: PAGA');
    expect(t).toMatch(/Rispondi su Ognissanti FC: LINK$/);
  });
  it('senza un indirizzo per gli inviti dice di aprire l\'app', () => {
    expect(callMessage({ ...base, roster: [row('a')], link: null })).toMatch(/Rispondi nell'app Ognissanti FC\.$/);
  });
  it('a data da decidere elenca le date', () => {
    const t = callMessage({ ...base, match: { ...m, date_options: ['2026-12-30T20:00:00Z', '2027-01-02T20:00:00Z'] }, roster: [], link: null });
    expect(t).toContain('quando giochiamo?');
    expect(t.split('\n- ').length).toBe(3);
  });
  it('un voto si scrive allo stesso modo ovunque', () => {
    expect([fmtVote(7), fmtVote(7.5), fmtVote(6.833), fmtVote(10)]).toEqual(['7,00', '7,50', '6,83', '10']);
  });
});
