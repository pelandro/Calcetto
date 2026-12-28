import { afterAll, describe, expect, it } from 'vitest';
import { db, getMatch, inHours, makeLeague, makeMatch, ok, playMatch, refused, signUp, sql, type Player } from './helpers';

afterAll(() => db.end());

const inbox = (p: Player, title: string) => ok<{ body: string }[]>(p.api.from('notifications').select('body').like('title', title));
const goal = (scorer: Player, assist: Player | null = null, own = false) => ({ team: 'A', scorer_id: scorer.memberId, assist_id: assist?.memberId ?? null, own_goal: own });

describe('cerca un sostituto', () => {
  const league = async () => {
    const l = await makeLeague(6);
    const id = await makeMatch(l.admin, l.leagueId, { p_starts_at: inHours(50), p_max_players: 8 });
    const answer = (p: Player, r: string) => ok(p.api.rpc('respond_to_match', { p_match: id, p_response: r }));
    await answer(l.admin, 'going');
    await answer(l.players[1], 'going');
    await answer(l.players[2], 'maybe');
    await answer(l.players[3], 'out');
    return { ...l, id, answer };
  };

  it('avvisa chi e\' in forse e chi tace, non chi ha detto di no, e dice quanti mancano', async () => {
    const { admin, players, id } = await league();
    expect(await ok(admin.api.rpc('call_substitutes', { p_match: id }))).toBe(3);
    for (const p of [players[2], players[4], players[5]]) expect((await inbox(p, 'Mancano 2 giocatori'))[0].body).toMatch(/^Per .*, Campo Test\. Ci sei\?$/);
    for (const p of players.slice(0, 2).concat(players[3])) expect(await inbox(p, 'Manca%')).toEqual([]);
    expect((await getMatch(admin, id)).called_at).toBeTruthy();
  });

  it('non due volte di fila, non a squadra fatta, non a partita cominciata, non da un giocatore', async () => {
    const { admin, players, id, answer } = await league();
    const call = (p = admin) => p.api.rpc('call_substitutes', { p_match: id });
    expect(await refused(call(players[1]))).toBe('not_allowed');
    const stranger = await signUp('Estraneo');
    expect(await refused(call(stranger))).toBe('not_member');
    await ok(call());
    expect(await refused(call())).toBe('too_soon');
    await sql(`update public.matches set called_at = now() - interval '7 hours' where id = $1`, [id]);
    await answer(players[2], 'going');
    await ok(call());
    expect(await inbox(players[4], 'Manca un giocatore')).toHaveLength(1);
    await sql('update public.matches set called_at = null where id = $1', [id]);
    await answer(players[4], 'going');
    expect(await refused(call())).toBe('full');
    await answer(players[4], 'out');
    await answer(players[5], 'out');
    expect(await refused(call())).toBe('nobody');
    await sql(`update public.matches set starts_at = now() - interval '1 minute' where id = $1`, [id]);
    expect(await refused(call())).toBe('bad_state');
  });
});

describe('intese e record', () => {
  it('conta insieme, vittorie e assist nelle due direzioni', async () => {
    const { admin, leagueId, players, seasonId } = await makeLeague(4);
    const [a, b, c, d] = players;
    await playMatch(admin, leagueId, [a, b], [c, d], [3, 1], () => 7, [goal(a, b), goal(a, b), goal(b, a)], 90);
    await playMatch(admin, leagueId, [a, b], [c, d], [0, 2], () => 7, [], 60);
    await playMatch(admin, leagueId, [a, c], [b, d], [1, 0], () => 7, [goal(a, c)], 30);
    const all = await ok<any[]>(admin.api.rpc('get_partnerships', { p_league: leagueId }));
    const pair = (x: Player, y: Player) => {
      const p = all.find((r) => [r.a, r.b].includes(x.memberId) && [r.a, r.b].includes(y.memberId));
      return p && { played: p.played, wins: p.wins, given: p.a === x.memberId ? p.a_to_b : p.b_to_a, taken: p.a === x.memberId ? p.b_to_a : p.a_to_b };
    };
    expect(pair(a, b)).toEqual({ played: 2, wins: 1, given: 1, taken: 2 });
    expect(pair(c, d)).toEqual({ played: 2, wins: 1, given: 0, taken: 0 });
    expect(pair(c, a)).toEqual({ played: 1, wins: 1, given: 1, taken: 0 });
    expect(pair(a, d)).toBeUndefined();
    expect(await ok(admin.api.rpc('get_partnerships', { p_league: leagueId, p_season: seasonId }))).toHaveLength(all.length);
  });

  it('i primati: pari merito compresi, serie spezzate da un\'assenza o da una sconfitta', async () => {
    const { admin, leagueId, players } = await makeLeague(5);
    const [a, b, c, d, e] = players;
    const none = await ok(admin.api.rpc('get_records', { p_league: leagueId }));
    expect(none).toEqual([]);
    // contro altri siamo tutti da una parte; la terza e' fra di noi e per la squadra non conta
    await playMatch(admin, leagueId, [a, b, c, d], [], [2, 0], () => 6, [goal(a), goal(a)], 120);
    const big = await playMatch(admin, leagueId, [a, b, c, e], [], [4, 1], (t) => (t === b ? 9 : 6), [goal(a), goal(a), goal(b), goal(b)], 100);
    await playMatch(admin, leagueId, [a, b], [c, d], [0, 7], () => 6, [], 80);
    const last = await playMatch(admin, leagueId, [a, c, d], [b], [1, 0], () => 6, [goal(c)], 60);
    await playMatch(admin, leagueId, [d, e, b], [], [2, 2], () => 6, [], 40);
    const rows = await ok<any[]>(admin.api.rpc('get_records', { p_league: leagueId }));
    const of = (kind: string) => rows.filter((r) => r.kind === kind).map((r) => ({ who: players.find((p) => p.memberId === r.member_id)?.name, match: r.match_id, value: Number(r.value) }));
    expect(of('win')).toEqual([{ who: undefined, match: big, value: 3 }]);
    expect(of('win_streak')).toEqual([{ who: undefined, match: last, value: 3 }]);
    expect(await ok(admin.api.rpc('get_team_record', { p_league: leagueId }))).toEqual([{ played: 5, wins: 3, draws: 1, losses: 0, goals_for: 9, goals_against: 3 }]);
    // stesso primato due volte: vale la partita piu' recente
    expect(of('goals').sort((x, y) => x.who!.localeCompare(y.who!))).toEqual([{ who: 'Ale', match: big, value: 2 }, { who: 'Bruno', match: big, value: 2 }]);
    expect(of('rating')).toEqual([{ who: 'Bruno', match: big, value: 9 }]);
    expect(of('played_streak')).toMatchObject([{ who: 'Bruno', value: 5 }]);
    expect(of('goal_streak')).toEqual([{ who: 'Ale', match: big, value: 2 }]);
  });

  it('un estraneo non vede niente', async () => {
    const { leagueId } = await makeLeague(1);
    const stranger = await signUp('Estraneo');
    expect(await refused(stranger.api.rpc('get_records', { p_league: leagueId }))).toBe('not_member');
    expect(await refused(stranger.api.rpc('get_partnerships', { p_league: leagueId }))).toBe('not_member');
    expect(await refused(stranger.api.rpc('get_team_record', { p_league: leagueId }))).toBe('not_member');
  });
});
