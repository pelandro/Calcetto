import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, getMatch, makeLeague, makeMatch, ok, refused, saveResult, uuid, type Player } from './helpers';

afterAll(() => db.end());
const roster = (p: Player, id: string) => ok<any[]>(p.api.from('roster_view').select().eq('match_id', id));
const member = (p: Player, id: string) => ok<any>(p.api.from('members_view').select().eq('id', id).single());
const number = (by: Player, id: string, n: number | null) => by.api.rpc('set_shirt_number', { p_member: id, p_number: n });
const stats = async (p: Player, leagueId: string, id: string) => (await ok<any[]>(p.api.rpc('get_league_stats', { p_league: leagueId }))).find((s) => s.member_id === id);
const history = (p: Player, id: string) => ok<any[]>(p.api.rpc('get_member_history', { p_member: id }));

/** Salva il risultato dicendo, per ognuno, quanti assist senza marcatore ha fatto. */
async function withAssists(by: Player, id: string, lines: [Player, 'A' | 'B', number?][], score: [number, number], goals: object[] = []): Promise<any> {
  const { version } = await getMatch(by, id);
  return by.api.rpc('save_result', {
    p_match: id, p_version: version, p_request: uuid(), p_score_a: score[0], p_score_b: score[1], p_goals: goals,
    p_lineup: lines.map(([p, team, n]) => ({ member_id: p.memberId, team, role: null, ...(n === undefined ? {} : { extra_assists: n }) })),
  });
}

describe('numero di maglia', () => {
  it('ognuno il suo, niente doppioni fra chi e\' in rosa, gli altri solo con i permessi', async () => {
    const { admin, players: [a, b, c], leagueId } = await makeLeague(3);
    await ok(number(b, b.memberId, 10));
    expect((await member(c, b.memberId)).shirt_number).toBe(10);
    const taken = await number(c, c.memberId, 10);
    expect(taken.error).toMatchObject({ hint: 'number_taken', message: 'Il 10 è già di Bruno.' });
    expect(await refused(number(c, c.memberId, 100))).toBe('bad_number');
    expect(await refused(number(c, b.memberId, 7))).toBe('not_allowed');
    await ok(number(admin, c.memberId, 0));
    expect((await member(a, c.memberId)).shirt_number).toBe(0);
    // ridare lo stesso numero non e' un errore, e si puo' togliere
    await ok(number(b, b.memberId, 10));
    await ok(number(b, b.memberId, null));
    await ok(number(c, c.memberId, 10));

    // l'organizzatore da' il numero agli ospiti, non ai compagni
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    const guest: string = await ok(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Zio', p_role: 'ATT' }));
    await ok(number(b, guest, 9));
    expect(await refused(number(b, c.memberId, 8))).toBe('not_allowed');
    // nessuno lo scrive direttamente nella tabella
    const direct = await b.api.from('league_members').update({ shirt_number: 99 }).eq('id', b.memberId);
    expect(direct.error).not.toBeNull();
  });

  it('chi esce libera il numero; rientrando lo ritrova solo se non l\'ha preso un altro', async () => {
    const { admin, players: [, b, c] } = await makeLeague(3);
    await ok(number(b, b.memberId, 5));
    await ok(admin.api.rpc('set_member_active', { p_member: b.memberId, p_active: false }));
    await ok(admin.api.rpc('set_member_active', { p_member: b.memberId, p_active: true }));
    expect((await member(admin, b.memberId)).shirt_number).toBe(5);
    await ok(admin.api.rpc('set_member_active', { p_member: b.memberId, p_active: false }));
    await ok(number(c, c.memberId, 5));
    await ok(admin.api.rpc('set_member_active', { p_member: b.memberId, p_active: true }));
    expect((await member(admin, b.memberId)).shirt_number).toBeNull();
    expect((await member(admin, c.memberId)).shirt_number).toBe(5);
  });

  it('unendo un ospite al suo profilo passa il numero, se il profilo non ne ha gia\' uno', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    const save = (name: string) => ok<string>(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: name, p_role: 'ATT' }));
    const one = await save('Zio');
    await ok(number(admin, one, 11));
    await ok(admin.api.rpc('merge_guest', { p_guest: one, p_member: b.memberId }));
    expect((await member(admin, b.memberId)).shirt_number).toBe(11);
    const two = await save('Nonno');
    await ok(number(admin, two, 4));
    await ok(number(c, c.memberId, 3));
    await ok(admin.api.rpc('merge_guest', { p_guest: two, p_member: c.memberId }));
    expect((await member(admin, c.memberId)).shirt_number).toBe(3);
  });
});

describe('assist senza marcatore', () => {
  it('conta come gli altri, anche per chi gioca con gli avversari, e non supera i gol senza nome', async () => {
    // quattro, perche' ognuno riceva i tre voti che servono per una pagella
    const { admin, players: [a, b, c, d], leagueId } = await makeLeague(4);
    const id = await makeMatch(admin, leagueId, { p_opponent: 'Bar Sport' });
    const goals = [{ team: 'A', scorer_id: a.memberId, assist_id: b.memberId }];
    // c gioca con gli avversari: il loro unico gol non ha un marcatore nostro, ma l'assist e' suo
    await ok(await withAssists(admin, id, [[a, 'A', 0], [b, 'A', 1], [c, 'B', 1], [d, 'A', 0]], [2, 1], goals));
    expect(Object.fromEntries((await roster(a, id)).filter((r) => r.played).map((r) => [r.member_id, r.extra_assists])))
      .toEqual({ [a.memberId]: 0, [b.memberId]: 1, [c.memberId]: 1, [d.memberId]: 0 });
    expect((await stats(a, leagueId, b.memberId)).assists).toBe(2);
    expect((await stats(a, leagueId, c.memberId)).assists).toBe(1);
    expect((await history(a, b.memberId))[0].assists).toBe(2);
    // due gol, uno con il marcatore: di senza nome ne resta uno solo
    expect(await refused(await withAssists(admin, id, [[a, 'A', 1], [b, 'A', 1], [c, 'B', 0]], [2, 1], goals))).toBe('too_many_assists');
    expect(await refused(await withAssists(admin, id, [[a, 'A', 0], [b, 'A', 0], [c, 'B', 2]], [2, 1], goals))).toBe('too_many_assists');

    for (const v of [a, b, c, d]) await ok(ballot(v, id, [a, b, c, d], () => 6));
    expect((await history(a, c.memberId))[0].xp.assists).toBeGreaterThan(0);
  });

  it('un\'app non aggiornata non li cancella, e li toglie solo se non ci stanno piu\'', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId);
    await ok(await withAssists(admin, id, [[a, 'A', 1], [b, 'A', 0]], [3, 0]));
    await ok(await saveResult(admin, id, [a, b], [], [3, 1]) as any);
    expect((await stats(a, leagueId, a.memberId)).assists).toBe(1);
    await ok(await saveResult(admin, id, [a, b], [], [0, 1]) as any);
    expect((await stats(a, leagueId, a.memberId)).assists).toBe(0);
  });

  it('chi esce dal risultato non se li porta dietro, e unendo un ospite passano al profilo', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const guest: string = await ok(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Zio', p_role: 'ATT' }));
    const zio = { memberId: guest } as Player;
    const id = await makeMatch(admin, leagueId);
    await ok(await withAssists(admin, id, [[a, 'A', 1], [zio, 'A', 1]], [2, 0]));
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: b.memberId }));
    expect((await stats(a, leagueId, b.memberId)).assists).toBe(1);
    await ok(await withAssists(admin, id, [[b, 'A', 1]], [2, 0]));
    expect((await roster(a, id)).find((r) => r.member_id === a.memberId)).toMatchObject({ played: false, extra_assists: 0 });
  });
});
