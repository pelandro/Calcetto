import { afterAll, describe, expect, it } from 'vitest';
import { atNoon, ballot, db, getMatch, inHours, makeLeague, makeMatch, ok, playMatch, refused, saveResult, sql, uuid, type Player } from './helpers';

afterAll(() => db.end());

const notices = (p: Player, match: string) => ok<any[]>(p.api.from('notifications').select('title, kind').eq('match_id', match).order('created_at'));
const status = (p: Player, match: string) => ok<any[]>(p.api.rpc('get_voting_status', { p_match: match }));
const skip = (p: Player, match: string, on = true) => p.api.rpc('skip_vote', { p_match: match, p_skip: on });

/** Sposta nel passato le date di un sondaggio gia' aperto. */
const expire = (id: string) =>
  sql(`update public.matches set date_options = array[now() - interval '3 days', now() - interval '1 day'], starts_at = now() - interval '3 days' where id = $1`, [id]);

describe('sondaggio scaduto', () => {
  it('non diventa una partita finita: niente risultato, la stagione si chiude, chi organizza viene avvisato', async () => {
    const { admin, players: [, b], leagueId, seasonId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(10) });
    await ok(admin.api.rpc('set_date_poll', { p_match: id, p_options: [inHours(10), inHours(20)] }));
    await expire(id);
    expect(await refused(await saveResult(admin, id, [admin], [b], [1, 0]) as any)).toBe('date_open');
    // si risponde ancora, anche se la prima proposta e' passata
    await ok(b.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    await atNoon(leagueId);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    expect((await notices(admin, id)).filter((n) => n.title === 'Scegli la data')).toHaveLength(1);
    expect((await notices(b, id)).map((n) => n.title)).not.toContain('Scegli la data');
    await ok(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Nuova' }));
    // si era giocato in una delle date proposte: la si sceglie a cose fatte, e poi c'e' il risultato
    const past = (await getMatch(admin, id)).date_options[1];
    await ok(admin.api.rpc('choose_date', { p_match: id, p_starts_at: past }));
    expect((await notices(b, id)).map((n) => n.title)).not.toContain('Data decisa');
    await ok(await saveResult(admin, id, [admin], [b], [1, 0]) as any);
  });
});

describe('serie spostata di una settimana', () => {
  it('si spostano anche le prossime gia\' in calendario, senza doppioni', async () => {
    const { admin, leagueId } = await makeLeague(2);
    const first = await makeMatch(admin, leagueId, { p_starts_at: inHours(24), p_repeat_weeks: 1 });
    // la settimana dopo e' gia' in calendario
    const { series_id } = await ok<any>(admin.api.from('matches').select('series_id').eq('id', first).single());
    await sql(`insert into public.matches (league_id, season_id, series_id, occurrence_date, starts_at, venue)
      select league_id, season_id, series_id, occurrence_date + 7, starts_at + interval '7 days', venue from public.matches where id = $1`, [first]);
    const days = async () => (await sql<{ d: Date }>(`select starts_at d from public.matches where series_id = $1 order by starts_at`, [series_id])).map((r) => r.d.getTime());
    const before = await days();
    const m = await getMatch(admin, first);
    const week = 7 * 86_400_000;
    await ok(admin.api.rpc('update_match', { p_match: first, p_version: m.version, p_starts_at: new Date(new Date(m.starts_at).getTime() + week).toISOString(), p_duration: 60, p_venue: 'Campo Test', p_address: null, p_max_players: 10, p_notes: null, p_whole_series: true }));
    expect((await days()).slice(0, 2)).toEqual(before.map((t) => t + week));
    expect(new Set(await days()).size).toBe((await days()).length);
    // e indietro di una settimana
    const again = await getMatch(admin, first);
    await ok(admin.api.rpc('update_match', { p_match: first, p_version: again.version, p_starts_at: m.starts_at, p_duration: 60, p_venue: 'Campo Test', p_address: null, p_max_players: 10, p_notes: null, p_whole_series: true }));
    expect((await days()).slice(0, 2)).toEqual(before);
  });
});

describe('registro', () => {
  it('eliminando una partita restano le righe che ne parlavano', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, [admin], [b], [2, 1]) as any);
    await ok(admin.api.rpc('delete_match', { p_match: id }));
    const log = await ok<any[]>(b.api.from('audit_log').select('action, match_id, details').eq('league_id', leagueId).order('id'));
    const saved = log.find((x) => x.action === 'result_saved');
    expect(saved).toMatchObject({ match_id: null, details: { score: '2-1' } });
    expect(saved.details.match).toBeTruthy();
    expect(log.map((x) => x.action)).toContain('match_deleted');
  });
});

describe('rientro nella lega', () => {
  it('chi e\' uscito da se\' non si riammette; chi e\' stato rimosso si\'', async () => {
    const { admin, players: [, b, c], leagueId, inviteCode } = await makeLeague(3);
    await ok(b.api.rpc('leave_league', { p_league: leagueId }));
    expect(await refused(admin.api.rpc('set_member_active', { p_member: b.memberId, p_active: true }))).toBe('left_by_choice');
    await ok(b.api.rpc('join_league', { p_code: inviteCode }));
    await ok(admin.api.rpc('set_member_active', { p_member: c.memberId, p_active: false }));
    await ok(admin.api.rpc('set_member_active', { p_member: c.memberId, p_active: true }));
    await ok(c.api.rpc('delete_my_account'));
    expect(await refused(admin.api.rpc('set_member_active', { p_member: c.memberId, p_active: true }))).toBe('left_by_choice');
  });
});

describe('pagelle senza obbligo', () => {
  async function played(size = 3, settings: Record<string, number> = {}) {
    const league = await makeLeague(size, settings);
    const id = await makeMatch(league.admin, league.leagueId);
    await ok(await saveResult(league.admin, id, league.players, [], [1, 0]) as any);
    return { ...league, id };
  }

  it('se passano tutti la partita si chiude subito e non parte nessun avviso', async () => {
    const { admin, players: [a, b, c], id } = await played();
    await ok(skip(a, id));
    expect((await status(b, id)).find((v) => v.member_id === a.memberId)).toMatchObject({ done: true, skipped: true });
    expect(await ok<any[]>(a.api.rpc('my_open_ballots'))).toEqual([]);
    await ok(skip(b, id));
    await ok(skip(c, id));
    expect((await getMatch(admin, id)).status).toBe('closed');
    expect((await notices(b, id)).map((n) => n.kind)).not.toContain('results_published');
  });

  it('chi aveva passato puo\' ripensarci, e chi ha votato non puo\' passare', async () => {
    const { players, id } = await played(4);
    const [a, b] = players;
    await ok(skip(a, id));
    await ok(skip(a, id, false));
    expect((await status(a, id)).filter((v) => v.i_must_vote)).toHaveLength(3);
    await ok(skip(a, id));
    await ok(ballot(a, id, players, () => 7));
    expect((await status(a, id)).find((v) => v.member_id === a.memberId)).toMatchObject({ done: true, skipped: false });
    expect(await refused(skip(a, id))).toBe('already_voted');
    await ok(skip(b, id));
  });

  it('la riservatezza la decide la lega: chi amministra legge anche la scheda mandata come segreta', async () => {
    const { admin, players, id } = await played();
    const [, b] = players;
    await ok(b.api.rpc('submit_ballot', { p_match: id, p_request: uuid(), p_visibility: 'secret', p_votes: players.filter((p) => p !== b).map((p) => ({ member_id: p.memberId, score: 6 })) }));
    for (const p of players.filter((x) => x !== b)) await ok(ballot(p, id, players, () => 7));
    const votes = await ok<any[]>(admin.api.rpc('get_match_votes', { p_match: id }));
    expect(votes.filter((v) => v.voter_id === b.memberId)).toHaveLength(2);
    expect(await refused(b.api.rpc('get_match_votes', { p_match: id }))).toBe('not_allowed');
  });

  it('con l\'ora fissa le pagelle aspettano quell\'ora', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    await ok(admin.api.from('leagues').update({ reveal_hour: 21 }).eq('id', leagueId));
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, players, [], [1, 0]) as any);
    const hour = async () => (await sql<{ h: string }>(`select to_char(voting_closes_at at time zone 'Europe/Rome', 'HH24:MI') h from public.matches where id = $1`, [id]))[0].h;
    expect(await hour()).toBe('21:00');
    for (const p of players) await ok(ballot(p, id, players, () => 7));
    const m = await getMatch(admin, id);
    expect(m.status).toBe('voting');
    expect(await hour()).toBe('21:00');
    expect(new Date(m.voting_closes_at).getTime() - Date.now()).toBeLessThan(25 * 3600_000);
    await sql('update public.matches set voting_closes_at = now() where id = $1', [id]);
    await sql('select private.run_jobs()');
    expect((await getMatch(admin, id)).status).toBe('closed');
  });
});

describe('chi conferma e poi non viene', () => {
  it('lo vede solo chi organizza: assenze e ritiri dell\'ultimo giorno', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    const reliability = async () => (await ok<any[]>(admin.api.rpc('get_reliability', { p_member: b.memberId })))[0];

    // conferma e non si presenta
    const missed = await makeMatch(admin, leagueId, { p_starts_at: inHours(30) });
    await ok(b.api.rpc('respond_to_match', { p_match: missed, p_response: 'going' }));
    await sql(`update public.matches set starts_at = now() - interval '2 hours' where id = $1`, [missed]);
    await ok(await saveResult(admin, missed, [admin], [c], [1, 0]) as any);
    // si ritira all'ultimo
    const late = await makeMatch(admin, leagueId, { p_starts_at: inHours(5) });
    await ok(b.api.rpc('respond_to_match', { p_match: late, p_response: 'going' }));
    await ok(b.api.rpc('respond_to_match', { p_match: late, p_response: 'out' }));
    // si ritira con giorni di anticipo: non conta
    const early = await makeMatch(admin, leagueId, { p_starts_at: inHours(80) });
    await ok(b.api.rpc('respond_to_match', { p_match: early, p_response: 'going' }));
    await ok(b.api.rpc('respond_to_match', { p_match: early, p_response: 'out' }));

    expect(await reliability()).toEqual({ confirmed: 1, missed: 1, late: 1 });
    await ok(b.api.rpc('respond_to_match', { p_match: late, p_response: 'going' }));
    expect((await reliability()).late).toBe(0);
    expect(await refused(c.api.rpc('get_reliability', { p_member: b.memberId }))).toBe('not_allowed');
  });
});

describe('le partite giocate', () => {
  it('squadre, gol e assist in un colpo solo, solo per chi e\' nella lega', async () => {
    const { admin, players: [a, b, c], leagueId } = await makeLeague(3);
    await playMatch(admin, leagueId, [a, b], [c], [1, 0], () => 7, [{ team: 'A', scorer_id: a.memberId, assist_id: b.memberId }]);
    const games = await ok<any[]>(b.api.rpc('get_league_games', { p_league: leagueId }));
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ score_a: 1, score_b: 0 });
    expect(games[0].players).toEqual(expect.arrayContaining([
      { id: a.memberId, team: 'A', goals: 1, assists: 0 },
      { id: b.memberId, team: 'A', goals: 0, assists: 1 },
    ]));
    const other = await makeLeague(2);
    expect(await refused(other.admin.api.rpc('get_league_games', { p_league: leagueId }))).toBe('not_member');
  });
});
