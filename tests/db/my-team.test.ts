import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, getMatch, inHours, makeLeague, makeMatch, ok, playMatch, refused, saveResult, sql, type Player } from './helpers';

afterAll(() => db.end());
const roster = (p: Player, id: string) => ok<any[]>(p.api.from('roster_view').select().eq('match_id', id));
const spots = async (p: Player, id: string) => Object.fromEntries((await roster(p, id)).filter((r) => r.team).map((r) => [r.member_id, [r.team, r.spot]]));
const going = (id: string, players: Player[]) => Promise.all(players.map((p) => ok(p.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }))));
const teams = async (by: Player, id: string, a: Player[], b: Player[], over: object = {}) =>
  by.api.rpc('save_teams', { p_match: id, p_version: (await getMatch(by, id)).version, p_team_a: a.map((p) => p.memberId), p_team_b: b.map((p) => p.memberId), p_name_a: 'Noi', p_name_b: 'Avversari', ...over });
const edit = async (by: Player, id: string, over: object = {}) => {
  const m = await getMatch(by, id);
  return by.api.rpc('update_match', { p_match: id, p_version: m.version, p_starts_at: m.starts_at, p_duration: m.duration_min, p_venue: m.venue, p_address: m.address, p_max_players: m.max_players, p_notes: m.notes, p_fee_cents: m.fee_cents, ...over });
};

describe('la nostra squadra', () => {
  it('formazione: modulo e posti si salvano, chi va con gli altri o si ritira lascia il posto', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a, b, c, d] = players;
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 6, p_opponent: '  Bar Sport ' });
    expect(await getMatch(admin, id)).toMatchObject({ team_a_name: 'Noi', team_b_name: 'Bar Sport', formation: null });
    await going(id, players);
    const at = { [a.memberId]: 0, [b.memberId]: 2, [c.memberId]: 1 };
    // quattro dei nostri in un tre contro tre: uno gioca con gli altri
    await ok(await teams(admin, id, [a, b, c], [d], { p_formation: '1-1', p_spots: at }) as any);
    expect(await spots(b, id)).toEqual({ [a.memberId]: ['A', 0], [b.memberId]: ['A', 2], [c.memberId]: ['A', 1], [d.memberId]: ['B', null] });
    expect((await getMatch(b, id)).formation).toBe('1-1');

    expect(await refused(await teams(admin, id, [a, b], [], { p_spots: { [a.memberId]: 1, [b.memberId]: 1 } }) as any)).toBe('same_spot');
    expect(await refused(await teams(admin, id, [a], [], { p_formation: '3 a caso' }) as any)).toBe('23514');
    await ok(await teams(admin, id, [a, b], [c, d], { p_formation: '2', p_spots: at }) as any);
    expect((await spots(b, id))[c.memberId]).toEqual(['B', null]);
    await ok(b.api.rpc('respond_to_match', { p_match: id, p_response: 'out' }));
    expect((await roster(a, id)).find((r) => r.member_id === b.memberId)).toMatchObject({ team: null, spot: null });
    // cambiando quanti si gioca, modulo e posti non valgono piu', le squadre si'
    await ok(await edit(admin, id, { p_max_players: 10 }) as any);
    expect((await getMatch(a, id)).formation).toBeNull();
    expect((await spots(a, id))[a.memberId]).toEqual(['A', null]);
  });

  it('le versioni installate dell\'app continuano a salvare squadre e risultato senza i parametri nuovi', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(-1) });
    await db.query("insert into public.match_participants (match_id, member_id, league_id, response, going_since) select $1, id, league_id, 'going', now() from public.league_members where league_id = $2", [id, leagueId]);
    await ok(await teams(admin, id, [a], [b]) as any);
    await ok(await saveResult(admin, id, [a], [b], [1, 1]) as any);
    expect(await getMatch(a, id)).toMatchObject({ formation: null, status: 'voting' });
  });

  it('risultato senza giocatori avversari: gol subiti senza autore, vittoria e porta inviolata contano', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const [a, b, c] = players;
    const id = await makeMatch(admin, leagueId, { p_max_players: 6 });
    const line = players.map((p, i) => ({ member_id: p.memberId, team: 'A', role: i ? 'DIF' : 'POR', spot: i }));
    await ok(await saveResult(admin, id, players, [], [2, 0], [{ team: 'A', scorer_id: b.memberId, assist_id: c.memberId }], { p_lineup: line, p_formation: '2' }) as any);
    expect(await getMatch(a, id)).toMatchObject({ formation: '2', score_b: 0 });
    expect((await spots(a, id))[c.memberId]).toEqual(['A', 2]);
    for (const v of players) await ok(ballot(v, id, players, () => 7));
    const st = (await ok<any[]>(a.api.rpc('get_league_stats', { p_league: leagueId }))).find((s) => s.member_id === a.memberId);
    expect(st).toMatchObject({ wins: 1, clean_sheets: 1, conceded: 0 });
    // correggendo il risultato con quattro gol presi, il modulo resta se non lo si manda
    await ok(await saveResult(admin, id, players, [], [2, 4]) as any);
    expect((await getMatch(a, id)).formation).toBe('2');
  });

  it('unendo un ospite al suo profilo resta anche il posto in campo', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const guest: string = await ok(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Zio', p_role: 'ATT' }));
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, [], [], [1, 0], [], { p_lineup: [{ member_id: a.memberId, team: 'A', spot: 0 }, { member_id: guest, team: 'A', role: 'ATT', spot: 3 }] }) as any);
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: b.memberId }));
    expect((await spots(a, id))[b.memberId]).toEqual(['A', 3]);
  });
});

describe('modificare ed eliminare', () => {
  it('una partita giocata si corregge: durata libera, campo, giorno; mai nel futuro, e l\'Overall segue l\'ordine giusto', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a, b, c, d] = players;
    const one = await playMatch(admin, leagueId, [a, b], [c, d], [1, 0], () => 6, [], 50);
    const two = await playMatch(admin, leagueId, [a, b], [c, d], [1, 0], () => 8, [], 26);
    const overall = async () => (await ok<any[]>(a.api.rpc('get_league_stats', { p_league: leagueId }))).find((s) => s.member_id === a.memberId);
    const was = await overall();
    expect(was.last_rating).toBe(8);
    await ok(await edit(admin, two, { p_starts_at: inHours(-80), p_duration: 75, p_venue: 'Altro campo' }) as any);
    expect(await getMatch(a, two)).toMatchObject({ duration_min: 75, venue: 'Altro campo', status: 'closed', score_a: 1 });
    const now = await overall();
    expect(now.last_rating).toBe(6);
    expect(now.overall).not.toBe(was.overall);
    expect(await refused(await edit(admin, two, { p_starts_at: inHours(5) }) as any)).toBe('bad_date');
    expect(await refused(await edit(admin, two, { p_duration: 5 }) as any)).toBe('23514');
    expect(await refused(await edit(b, one) as any)).toBe('not_allowed');
    // nessun avviso per una partita gia' giocata
    expect(await ok<any[]>(b.api.from('notifications').select().eq('kind', 'match_updated'))).toHaveLength(0);
  });

  it('eliminare una partita giocata toglie tutto e rimette a posto i numeri; resta scritto nel registro', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a, b, c, d] = players;
    await playMatch(admin, leagueId, [a, b], [c, d], [1, 0], () => 6, [], 50);
    const wrong = await playMatch(admin, leagueId, [a, b], [c, d], [3, 0], () => 9, [{ team: 'A', scorer_id: a.memberId, assist_id: b.memberId }], 2);
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    expect(await refused(c.api.rpc('delete_match', { p_match: wrong }))).toBe('not_allowed');
    expect(await refused(b.api.rpc('delete_match', { p_match: wrong }))).toBe('not_allowed');
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'vice' }));
    await ok(b.api.rpc('delete_match', { p_match: wrong }));
    expect(await sql('select 1 from public.votes where match_id = $1 union all select 1 from public.goals where match_id = $1 union all select 1 from public.match_participants where match_id = $1', [wrong])).toEqual([]);
    const st = (await ok<any[]>(a.api.rpc('get_league_stats', { p_league: leagueId }))).find((s) => s.member_id === a.memberId);
    expect(st).toMatchObject({ played: 1, goals: 0, last_rating: 6 });
    const [log] = await ok<any[]>(a.api.from('audit_log').select().eq('action', 'match_deleted'));
    expect(log).toMatchObject({ actor_id: b.memberId, match_id: null, details: { score: '3-0', venue: 'Campo Test' } });
    expect(await refused(b.api.rpc('delete_match', { p_match: wrong }))).toBe('not_found');
  });

  it('eliminare una stagione archiviata a meta\': i premi si rifanno', async () => {
    const { admin, players, leagueId, seasonId } = await makeLeague(4);
    const [a, b, c, d] = players;
    await playMatch(admin, leagueId, [a, b], [c, d], [1, 0], () => 6, [{ team: 'A', scorer_id: a.memberId }], 50);
    const wrong = await playMatch(admin, leagueId, [a, b], [c, d], [2, 0], () => 6, [0, 1].map(() => ({ team: 'A', scorer_id: b.memberId })), 26);
    await ok(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Nuova' }));
    const top = async () => (await ok<any[]>(a.api.rpc('get_season_awards', { p_season: seasonId }))).filter((x) => x.kind === 'top_scorer').map((x) => x.member_id);
    expect(await top()).toEqual([b.memberId]);
    await ok(admin.api.rpc('delete_match', { p_match: wrong }));
    expect(await top()).toEqual([a.memberId]);
  });

  it('una convocazione eliminata avvisa chi c\'era, e la ricorrenza non la ricrea', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const one = await makeMatch(admin, leagueId, { p_starts_at: inHours(30), p_repeat_weeks: 1 });
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    await ok(admin.api.rpc('delete_match', { p_match: one }));
    const [note] = await ok<any[]>(b.api.from('notifications').select().eq('kind', 'match_cancelled'));
    expect(note.match_id).toBeNull();
    await sql('select private.generate_series_matches()');
    expect(await ok<any[]>(b.api.from('matches').select('id').eq('league_id', leagueId).lt('starts_at', inHours(24 * 6)))).toHaveLength(0);

    const { admin: other, leagueId: two } = await makeLeague(1);
    const first = await makeMatch(other, two, { p_starts_at: inHours(24), p_repeat_weeks: 1 });
    await sql('update public.match_series set first_date = first_date + 2 where league_id = $1', [two]);
    await sql('select private.generate_series_matches()');
    expect(await ok<any[]>(other.api.from('matches').select('id').eq('league_id', two))).toHaveLength(2);
    await ok(other.api.rpc('delete_match', { p_match: first, p_stop_series: true }));
    await sql('select private.generate_series_matches()');
    expect(await ok<any[]>(other.api.from('matches').select('id').eq('league_id', two))).toHaveLength(0);
  });
});

describe('dati della carta', () => {
  it('ognuno scrive i suoi, i compagni li leggono, valori assurdi rifiutati', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const mine = { birth_date: '1998-05-04', tag: 'ALE', foot: 'left' };
    await ok(a.api.from('profiles').update(mine).eq('id', a.userId));
    const seen = await ok<any>(b.api.from('members_view').select().eq('league_id', leagueId).eq('id', a.memberId).single());
    // del compagno arrivano sigla e piede com'e' scritto; della nascita solo quanto basta per l'eta'
    expect(seen).toMatchObject({ tag: mine.tag, foot: mine.foot });
    expect(seen.birth_date).not.toBe(mine.birth_date);
    expect(await ok<any>(a.api.from('members_view').select().eq('id', a.memberId).single())).toMatchObject(mine);
    for (const bad of [{ tag: 'ale' }, { tag: 'TROPPO' }, { foot: 'su' }, { birth_date: '1800-01-01' }]) {
      expect(await refused(a.api.from('profiles').update(bad).eq('id', a.userId))).toBe('23514');
    }
    await b.api.from('profiles').update({ tag: 'XXX' }).eq('id', admin.userId);
    expect((await ok<any>(a.api.from('profiles').select('tag').eq('id', a.userId).single())).tag).toBe('ALE');
  });
});
