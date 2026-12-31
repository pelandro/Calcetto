import { afterAll, describe, expect, it } from 'vitest';
import { atNoon, ballot, db, getMatch, inHours, lineup, makeLeague, makeMatch, ok, playMatch, refused, saveResult, signUp, sql, uuid, type Player } from './helpers';

afterAll(() => db.end());

const roster = (p: Player, id: string) => ok<any[]>(p.api.from('roster_view').select().eq('match_id', id));
const going = async (id: string, players: Player[]) => { for (const p of players) await ok(p.api.rpc('respond_to_match', { p_match: id, p_response: 'going' })); };
const teams = async (by: Player, id: string, a: Player[], b: Player[], over: object = {}) => {
  const m = await getMatch(by, id);
  return by.api.rpc('save_teams', { p_match: id, p_version: m.version, p_team_a: a.map((p) => p.memberId), p_team_b: b.map((p) => p.memberId), p_name_a: m.team_a_name, p_name_b: m.team_b_name, ...over });
};
const edit = async (by: Player, id: string, over: object = {}) => {
  const m = await getMatch(by, id);
  return by.api.rpc('update_match', { p_match: id, p_version: m.version, p_starts_at: m.starts_at, p_duration: m.duration_min, p_venue: m.venue, p_address: m.address, p_max_players: m.max_players, p_notes: m.notes, p_fee_cents: m.fee_cents, ...over });
};
const notices = (p: Player, id: string) => sql<{ title: string; body: string }>('select title, body from public.notifications where user_id = $1 and match_id = $2 order by created_at', [p.userId, id]);

describe('partite fra di noi', () => {
  it('due squadre nostre: nomi, posti in campo di entrambe, fuori dal bilancio; tornando contro altri il secondo campo si svuota', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a, b, c, d] = players;
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4, p_internal: true, p_opponent: 'Ignorato' });
    expect(await getMatch(a, id)).toMatchObject({ internal: true, team_a_name: 'Chiari', team_b_name: 'Scuri' });
    await going(id, players);
    // lo stesso numero indica posti diversi nelle due squadre
    const spots = { [a.memberId]: 0, [b.memberId]: 1, [c.memberId]: 0, [d.memberId]: 1 };
    await ok(await teams(admin, id, [a, b], [c, d], { p_formation: '1', p_formation_b: '1', p_spots: spots }) as any);
    const by = Object.fromEntries((await roster(a, id)).map((r) => [r.member_id, [r.team, r.spot]]));
    expect(by).toEqual({ [a.memberId]: ['A', 0], [b.memberId]: ['A', 1], [c.memberId]: ['B', 0], [d.memberId]: ['B', 1] });
    expect((await getMatch(a, id)).formation_b).toBe('1');
    expect((await notices(c, id)).at(-1)?.body).toBe('Sei nella squadra Scuri.');
    expect(await refused(await teams(admin, id, [a, b], [c, d], { p_spots: { [c.memberId]: 1, [d.memberId]: 1 } }) as any)).toBe('same_spot');

    await ok(await edit(admin, id, { p_internal: false, p_opponent: 'Bar Sport' }) as any);
    expect(await getMatch(a, id)).toMatchObject({ internal: false, team_a_name: 'Noi', team_b_name: 'Bar Sport', formation_b: null });
    expect((await roster(a, id)).filter((r) => r.team === 'B').map((r) => r.spot)).toEqual([null, null]);
    expect((await notices(b, id)).at(-1)?.body).toContain('contro Bar Sport');
    // chi non manda p_internal non lo cambia
    await ok(await edit(admin, id, { p_internal: true }) as any);
    await ok(await edit(admin, id, { p_venue: 'Altro campo' }) as any);
    expect(await getMatch(a, id)).toMatchObject({ internal: true, team_a_name: 'Chiari', team_b_name: 'Scuri' });
  });

  it('anche un quattro contro quattro fra di noi e\' fuori dal bilancio della squadra, pure se i Chiari sono il doppio', async () => {
    const { admin, players: [a, b, c], leagueId } = await makeLeague(3);
    const id = await makeMatch(admin, leagueId, { p_internal: true });
    await ok(await saveResult(admin, id, [a, b], [c], [3, 1]) as any);
    const [record] = await ok<any[]>(a.api.rpc('get_team_record', { p_league: leagueId }));
    expect(record).toMatchObject({ played: 1, wins: 0, losses: 0, goals_for: 0 });
  });

  it('per chiamare i mancanti servono tutti i posti, e la ricorrenza resta fra di noi', async () => {
    const { admin, players: [a, b, c], leagueId } = await makeLeague(3);
    // fra tre giorni: cosi' «domani», piu' sotto, e' sempre una data libera, a qualunque ora giri il test
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(80), p_max_players: 4, p_internal: true, p_repeat_weeks: 1 });
    await going(id, [a, b]);
    // due su quattro: contro altri basterebbero, fra di noi ne mancano due
    expect(await ok(admin.api.rpc('call_substitutes', { p_match: id }))).toBe(1);
    expect((await notices(c, id)).at(-1)?.title).toBe('Mancano 2 giocatori');
    const { series_id } = await getMatch(a, id);
    await sql("update public.match_series set first_date = current_date + 1 where id = $1", [series_id]);
    await sql('select private.generate_series_matches($1)', [series_id]);
    const next = await sql('select internal, team_a_name, team_b_name from public.matches where series_id = $1 and id <> $2', [series_id, id]);
    expect(next.length).toBeGreaterThan(0);
    expect(next[0]).toEqual({ internal: true, team_a_name: 'Chiari', team_b_name: 'Scuri' });
  });
});

describe('porto un amico', () => {
  it('chiunque aggiunge un ospite, entra in coda, lo stesso nome e\' lo stesso ospite; lo toglie chi l\'ha portato o chi organizza', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4 });
    const friend: string = await ok(b.api.rpc('bring_friend', { p_match: id, p_name: '  Gigi ' }));
    expect((await roster(b, id)).find((r) => r.member_id === friend)).toMatchObject({ response: 'going', brought_by: b.memberId, in_squad: true });
    expect(await refused(c.api.rpc('bring_friend', { p_match: id, p_name: 'gigi' }))).toBe('already_in');
    expect(await refused(c.api.rpc('bring_friend', { p_match: id, p_name: 'Carlo' }))).toBe('name_taken');
    expect(await refused(c.api.rpc('bring_friend', { p_match: id, p_name: ' ' }))).toBe('bad_name');
    expect(await refused(c.api.rpc('remove_friend', { p_match: id, p_member: friend }))).toBe('not_allowed');
    expect(await refused(b.api.rpc('remove_friend', { p_match: id, p_member: c.memberId }))).toBe('not_friend');

    // tolto subito, l'ospite creato per sbaglio non resta nella lega
    await ok(b.api.rpc('remove_friend', { p_match: id, p_member: friend }));
    expect(await ok<any[]>(b.api.from('members_view').select().eq('league_id', leagueId).eq('is_guest', true))).toHaveLength(0);

    // un ospite che ha gia' una storia resta, e la settimana dopo si riusa
    const zio: string = await ok(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Zio', p_role: 'ATT' }));
    expect(await ok(c.api.rpc('bring_friend', { p_match: id, p_name: 'zio' }))).toBe(zio);
    await ok(admin.api.rpc('remove_friend', { p_match: id, p_member: zio }));
    expect(await ok<any[]>(b.api.from('members_view').select().eq('id', zio))).toHaveLength(1);

    for (const n of ['Uno', 'Due', 'Tre']) await ok(c.api.rpc('bring_friend', { p_match: id, p_name: n }));
    expect(await refused(c.api.rpc('bring_friend', { p_match: id, p_name: 'Quattro' }))).toBe('too_many');
    await ok(admin.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    await ok(b.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    expect((await roster(b, id)).find((r) => r.member_id === b.memberId)).toMatchObject({ waitlisted: true });
  });

  it('chi non e\' della lega non porta nessuno, e a partita cominciata e\' tardi', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const stranger = await signUp('Estraneo');
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(-1) });
    expect(await refused(stranger.api.rpc('bring_friend', { p_match: id, p_name: 'Tizio' }))).toBe('not_member');
    expect(await refused(b.api.rpc('bring_friend', { p_match: id, p_name: 'Tizio' }))).toBe('bad_state');
  });
});

describe('sondaggio sulla data', () => {
  it('si propone, si vota, si sceglie: la data diventa quella e le proposte spariscono', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    const dates = [inHours(72), inHours(48)];
    const id = uuid();
    await ok(admin.api.rpc('create_match', { p_id: id, p_league: leagueId, p_starts_at: inHours(1), p_duration: 60, p_venue: 'Campo', p_address: null, p_max_players: 10, p_notes: null, p_date_options: dates }));
    let m = await getMatch(b, id);
    expect(m.date_options).toHaveLength(2);
    // la prima in ordine di tempo fa da data provvisoria
    expect(m.starts_at).toBe(m.date_options[0]);
    expect((await notices(b, id)).at(-1)?.title).toBe('Quando giochiamo?');
    const [early, late] = m.date_options;
    expect(await refused(b.api.rpc('vote_date', { p_match: id, p_picks: [inHours(100)] }))).toBe('bad_date');
    await ok(b.api.rpc('vote_date', { p_match: id, p_picks: [early, late] }));
    await ok(c.api.rpc('vote_date', { p_match: id, p_picks: [late] }));
    await ok(c.api.rpc('vote_date', { p_match: id, p_picks: [] }));
    await ok(c.api.rpc('vote_date', { p_match: id, p_picks: [late] }));
    expect(await ok<any[]>(admin.api.from('date_votes').select().eq('match_id', id))).toHaveLength(2);
    expect(await refused(b.api.rpc('choose_date', { p_match: id, p_starts_at: late }))).toBe('not_allowed');
    await ok(admin.api.rpc('choose_date', { p_match: id, p_starts_at: late }));
    m = await getMatch(b, id);
    expect([m.starts_at, m.date_options]).toEqual([late, null]);
    expect(await ok<any[]>(admin.api.from('date_votes').select().eq('match_id', id))).toHaveLength(0);
    expect((await notices(c, id)).at(-1)?.title).toBe('Data decisa');
    expect(await refused(b.api.rpc('vote_date', { p_match: id, p_picks: [late] }))).toBe('bad_state');
  });

  it('si apre anche dopo, vuole da due a quattro date future, e scrivere una data a mano lo chiude', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(30) });
    const poll = (options: string[]) => admin.api.rpc('set_date_poll', { p_match: id, p_options: options });
    expect(await refused(poll([inHours(40)]))).toBe('bad_poll');
    expect(await refused(poll([inHours(-1), inHours(40)]))).toBe('bad_date');
    expect(await refused(b.api.rpc('set_date_poll', { p_match: id, p_options: [inHours(40), inHours(50)] }))).toBe('not_allowed');
    await ok(poll([inHours(40), inHours(50)]));
    await ok(b.api.rpc('vote_date', { p_match: id, p_picks: (await getMatch(b, id)).date_options }));
    await ok(await edit(admin, id, { p_starts_at: inHours(60) }) as any);
    expect((await getMatch(b, id)).date_options).toBeNull();
    await ok(poll([inHours(40), inHours(50)]));
    await ok(poll([]));
    expect((await getMatch(b, id)).date_options).toBeNull();
    expect(await refused(admin.api.rpc('create_match', { p_id: uuid(), p_league: leagueId, p_starts_at: inHours(5), p_duration: 60, p_venue: 'X', p_address: null, p_max_players: 10, p_notes: null, p_repeat_weeks: 1, p_date_options: [inHours(40), inHours(50)] }))).toBe('bad_poll');
  });

  it('finche\' la data e\' da decidere nessuno viene sollecitato', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(10) });
    await ok(admin.api.rpc('set_date_poll', { p_match: id, p_options: [inHours(10), inHours(20)] }));
    await sql("update public.matches set created_at = now() - interval '5 hours' where id = $1", [id]);
    await sql('select private.run_jobs()');
    expect((await notices(b, id)).map((n) => n.title)).not.toContain('Allora, ci sei?');
    await ok(admin.api.rpc('set_date_poll', { p_match: id, p_options: [] }));
    await atNoon(leagueId);
    await sql('select private.run_jobs()');
    expect((await notices(b, id)).map((n) => n.title)).toContain('Allora, ci sei?');
  });
});

describe('voti correggibili', () => {
  it('finche\' la votazione e\' aperta la scheda si rimanda, senza diventare piu\' aperta di quanto promesso', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const [a, b, c] = players;
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, players, [], [1, 0]) as any);
    const send = (scores: number[], over: object = {}) => a.api.rpc('submit_ballot', {
      p_match: id, p_request: uuid(), p_votes: [{ member_id: b.memberId, score: scores[0] }, { member_id: c.memberId, score: scores[1] }], ...over,
    });
    const mine = async () => Object.fromEntries((await ok<any[]>(a.api.rpc('get_my_ballot', { p_match: id }))).map((v) => [v.target_id, Number(v.score)]));
    expect(await mine()).toEqual({});
    await ok(send([6, 7]));
    expect(await refused(send([8, 8]))).toBe('already_voted');
    await ok(send([8, 8.5], { p_replace: true, p_visibility: 'everyone' }));
    expect(await mine()).toEqual({ [b.memberId]: 8, [c.memberId]: 8.5 });
    expect(await sql('select visibility from public.ballots where match_id = $1', [id])).toEqual([{ visibility: 'admins' }]);
    expect(await refused(send([8, 3], { p_replace: true }))).toBe('bad_score');
    expect(await mine()).toEqual({ [b.memberId]: 8, [c.memberId]: 8.5 });
    // quando votano tutti si chiude, e da li' non si cambia piu'
    for (const v of [b, c]) await ok(ballot(v, id, players, () => 6));
    expect((await getMatch(a, id)).status).toBe('closed');
    expect(await refused(send([9, 9], { p_replace: true }))).toBe('voting_closed');
    expect(await refused(a.api.rpc('get_my_ballot', { p_match: id }))).toBe('voting_closed');
  });
});

describe('lega e persone', () => {
  it('link e Porcobaleno li cambia solo chi amministra, e i link devono essere https', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    await ok(admin.api.from('leagues').update({ pay_link: 'https://paypal.me/ognissanti', app_link: 'https://testflight.apple.com/join/abc', porcobaleno: false }).eq('id', leagueId));
    expect(await ok(b.api.from('leagues').select('pay_link, porcobaleno').eq('id', leagueId).single())).toEqual({ pay_link: 'https://paypal.me/ognissanti', porcobaleno: false });
    await ok(b.api.from('leagues').update({ pay_link: 'https://evil.example' }).eq('id', leagueId));
    expect((await ok<any>(b.api.from('leagues').select('pay_link').eq('id', leagueId).single())).pay_link).toBe('https://paypal.me/ognissanti');
    expect(await refused(admin.api.from('leagues').update({ pay_link: 'javascript:alert(1)' }).eq('id', leagueId))).toBe('23514');
  });

  it('dei compagni arriva un\'eta\' giusta ma non il giorno di nascita; il proprio resta esatto', async () => {
    const { players: [a, b], leagueId } = await makeLeague(2);
    const today = new Date();
    const born = `${today.getFullYear() - 30}-01-15`;
    await ok(a.api.from('profiles').update({ birth_date: born }).eq('id', a.userId));
    const seen = async (by: Player) => (await ok<any[]>(by.api.from('members_view').select().eq('league_id', leagueId))).find((m) => m.id === a.memberId).birth_date;
    const age = (d: string) => Math.floor((Date.now() - new Date(d).getTime()) / (365.2425 * 86400_000));
    expect(await seen(a)).toBe(born);
    const shown = await seen(b);
    expect(shown).not.toBe(born);
    expect(age(shown)).toBe(age(born));
    expect((await ok<any[]>(b.api.from('members_view').select().eq('id', b.memberId)))[0].birth_date).toBeNull();
  });

  it('le partite di prima e le app gia\' installate continuano come sempre', async () => {
    const { admin, players: [a, b], leagueId } = await makeLeague(2);
    const id = await playMatch(admin, leagueId, [a], [b], [2, 1], () => 7);
    expect(await getMatch(a, id)).toMatchObject({ internal: false, date_options: null, formation_b: null, status: 'closed' });
    expect(lineup([a], [b])).toHaveLength(2);
  });
});
