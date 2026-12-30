import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, getMatch, inHours, makeLeague, makeMatch, ok, type Player, playMatch, refused, saveResult, signUp, sql, uuid } from './helpers';

// Un test per ogni problema trovato nella revisione: tutti fallivano prima della correzione,
// tranne quello sulla formula dell'Overall, che sorveglia il calcolo riscritto.
afterAll(() => db.end());

const roster = (p: Player, id: string) => ok<any[]>(p.api.from('roster_view').select().eq('match_id', id));
const going = (match: string, ...players: Player[]) => players.reduce((q, p) => q.then(() => ok(p.api.rpc('respond_to_match', { p_match: match, p_response: 'going' })) as Promise<any>), Promise.resolve() as Promise<any>);
const inbox = (p: Player, kind: string, match?: string) => sql('select title, body from public.notifications where user_id = $1 and kind = $2 and ($3::uuid is null or match_id = $3) order by created_at', [p.userId, kind, match ?? null]);
const ratings = async (p: Player, id: string) => new Map((await ok<any[]>(p.api.from('match_ratings').select().eq('match_id', id))).map((r) => [r.member_id, r]));
const teams = async (by: Player, id: string, a: Player[], b: Player[], over: object = {}) =>
  ok(by.api.rpc('save_teams', { p_match: id, p_version: (await getMatch(by, id)).version, p_team_a: a.map((p) => p.memberId), p_team_b: b.map((p) => p.memberId), p_name_a: 'Chiari', p_name_b: 'Scuri', ...over }));
const edit = async (by: Player, id: string, over: object) => {
  const m = await getMatch(by, id);
  return by.api.rpc('update_match', { p_match: id, p_version: m.version, p_starts_at: m.starts_at, p_duration: m.duration_min, p_venue: m.venue, p_address: m.address, p_max_players: m.max_players, p_notes: m.notes, ...over });
};
/** Fa finta che la partita, creata per tempo, sia finita da un po'. */
const finishedAgo = (id: string, hours: number) => sql(`update public.matches set starts_at = now() - make_interval(hours => $2) - interval '1 hour', created_at = now() - interval '9 days' where id = $1`, [id, hours]);

describe('correggere una formazione', () => {
  it('togliere e rimettere un giocatore non perde i voti e non svela quello che ha dato', async () => {
    const { admin, players, leagueId } = await makeLeague(6);
    const last = players[5];
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, players.slice(0, 3), players.slice(3), [1, 0]) as any);
    // l'ultimo e' il piu' severo: se sparissero i suoi voti si capirebbe subito
    for (const p of players) await ok(ballot(p, id, players, () => (p === last ? 4 : 8)));
    const before = await ratings(admin, id);
    expect(before.get(admin.memberId).rating).toBe(7.2);

    await ok(saveResult(admin, id, players.slice(0, 3), players.slice(3, 5), [1, 0]) as any);
    const without = await ratings(admin, id);
    expect(without.has(last.memberId)).toBe(false);
    for (const p of players.slice(0, 5)) expect(without.get(p.memberId).rating).toBe(before.get(p.memberId).rating);

    await ok(saveResult(admin, id, players.slice(0, 3), players.slice(3), [1, 0]) as any);
    expect((await ratings(admin, id)).get(last.memberId)).toMatchObject({ rating: 8, votes_count: 5 });
    const [first] = await ok<any[]>(admin.api.from('audit_log').select().eq('match_id', id).eq('action', 'result_corrected').order('id'));
    expect(first.details).toMatchObject({ removed: [last.memberId], added: [] });
  });

  it('a votazione aperta: chi rientra non deve rivotare', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const [a, b, c, d, e] = players;
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, [a, b, e], [c, d], [1, 0]) as any);
    await ok(ballot(e, id, players, () => 6));
    await ok(saveResult(admin, id, [a, b], [c, d], [1, 0]) as any);
    await ok(saveResult(admin, id, [a, b, e], [c, d], [1, 0]) as any);
    const status = await ok<any[]>(e.api.rpc('get_voting_status', { p_match: id }));
    expect(status.find((s) => s.member_id === e.memberId).done).toBe(true);
    expect(status.some((s) => s.i_must_vote)).toBe(false);
  });
});

describe('chi se ne va', () => {
  it('lasciando la lega avvisa chi entra al suo posto e chi organizza', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4 });
    await going(id, ...players);
    await ok(players[1].api.rpc('leave_league', { p_league: leagueId }));
    expect((await roster(admin, id)).find((r) => r.member_id === players[4].memberId).in_squad).toBe(true);
    expect((await inbox(players[4], 'waitlist_promoted', id)).map((n) => n.title)).toEqual(['Sei dentro!']);
    expect((await inbox(admin, 'player_dropped', id)).map((n) => n.title)).toEqual(['Bruno ha dato forfait']);
  });

  it('chi viene rimosso avvisa gli altri organizzatori, non chi l\'ha rimosso', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    await ok(admin.api.rpc('set_member_role', { p_member: players[2].memberId, p_role: 'organizer' }));
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4 });
    await going(id, ...players);
    await ok(admin.api.rpc('set_member_active', { p_member: players[1].memberId, p_active: false }));
    expect(await inbox(players[4], 'waitlist_promoted', id)).toHaveLength(1);
    expect(await inbox(players[2], 'player_dropped', id)).toHaveLength(1);
    expect(await inbox(admin, 'player_dropped', id)).toEqual([]);
  });

  it('eliminando l\'account non resta un fantasma fra i confermati, e chi eredita la lega lo sa', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const [, b, c, , e] = players;
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4 });
    await going(id, ...players);
    await teams(admin, id, [admin, b], [c, players[3]]);
    await ok(admin.api.rpc('delete_my_account'));
    const r = await roster(b, id);
    expect(r.find((x) => x.member_id === admin.memberId)).toMatchObject({ response: 'out', in_squad: false, team: null });
    expect(r.find((x) => x.member_id === e.memberId).in_squad).toBe(true);
    expect(await inbox(e, 'waitlist_promoted', id)).toHaveLength(1);
    // b eredita la lega: riceve la gestione e resta scritto nel registro, senza il nome di chi se n'e' andato
    expect((await inbox(b, 'role_changed')).map((n) => n.title)).toEqual(['Ora amministri la lega']);
    expect((await inbox(b, 'player_dropped', id)).map((n) => n.title)).toEqual(['Un giocatore ha dato forfait']);
    const log = await ok<any[]>(b.api.from('audit_log').select().eq('league_id', leagueId));
    expect(log).toEqual([expect.objectContaining({ action: 'role_changed', actor_id: null, details: { member_id: b.memberId, from: 'member', to: 'admin' } })]);
  });

  it('se mancava solo il suo voto la votazione si chiude da sola: uscita, rimozione, account eliminato', async () => {
    const { admin, players, leagueId } = await makeLeague(7);
    const leave: ((p: Player) => PromiseLike<any>)[] = [
      (p) => p.api.rpc('leave_league', { p_league: leagueId }),
      (p) => admin.api.rpc('set_member_active', { p_member: p.memberId, p_active: false }),
      (p) => p.api.rpc('delete_my_account'),
    ];
    for (const [i, go] of leave.entries()) {
      const quitter = players[4 + i];
      const four = players.slice(0, 4);
      const all = [...four, quitter];
      const id = await makeMatch(admin, leagueId);
      await ok(saveResult(admin, id, all.slice(0, 2), all.slice(2), [1, 0]) as any);
      for (const p of four) await ok(ballot(p, id, all, () => 7));
      expect((await getMatch(admin, id)).status).toBe('voting');
      await ok(go(quitter));
      expect((await getMatch(admin, id)).status, `caso ${i}`).toBe('closed');
      expect((await ratings(admin, id)).get(quitter.memberId).rating).toBe(7);
    }
  });

  it('chi ha giocato ed esce prima del risultato resta in formazione', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(5) });
    await going(id, ...players);
    await teams(admin, id, players.slice(0, 2), players.slice(2));
    await finishedAgo(id, 1);
    await ok(players[3].api.rpc('leave_league', { p_league: leagueId }));
    expect((await roster(admin, id)).find((r) => r.member_id === players[3].memberId)).toMatchObject({ response: 'going', team: 'B' });
  });
});

describe('avvisi', () => {
  it('a chi organizza, quando manca il risultato: alla fine e il giorno dopo, mai due volte', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const [late, old] = [await makeMatch(admin, leagueId, { p_starts_at: inHours(5) }), await makeMatch(admin, leagueId, { p_starts_at: inHours(6) })];
    // registrata a cose fatte: la sta gia' sistemando chi l'ha creata
    const past = await makeMatch(admin, leagueId, { p_starts_at: inHours(-3) });
    const empty = await makeMatch(admin, leagueId, { p_starts_at: inHours(7) });
    for (const id of [late, old, past]) await ok(admin.api.rpc('respond_to_match', { p_match: id, p_response: 'going', p_member: players[1].memberId }));
    await finishedAgo(late, 1); await finishedAgo(old, 48); await finishedAgo(empty, 1);
    // a qualunque ora giri il test, nella lega e' mezzogiorno passato
    await sql(`update public.leagues set timezone = (select name from pg_timezone_names where name like 'Etc/%' and (now() at time zone name)::time between '12:00' and '13:00' limit 1) where id = $1`, [leagueId]);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    expect((await inbox(admin, 'result_reminder', late)).map((n) => n.title)).toEqual(['Com\'è finita?']);
    expect((await inbox(admin, 'result_reminder', old)).map((n) => n.title)).toEqual(['Manca il risultato']);
    expect(await inbox(admin, 'result_reminder', past)).toEqual([]);
    expect(await inbox(admin, 'result_reminder', empty)).toEqual([]);
    expect(await inbox(players[1], 'result_reminder')).toEqual([]);
  });

  it('squadre: avvisa solo chi entra o cambia, e tace quando si chiede', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const [a, b, c, d, e] = players;
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    await going(id, ...players);
    const count = async () => (await Promise.all([a, b, c, d, e].map(async (p) => (await inbox(p, 'teams_published', id)).length))).join('');
    await teams(admin, id, [a, b], [c, d]);
    expect(await count()).toBe('01110'); // chi le ha fatte lo sa gia'
    await teams(admin, id, [a, b], [c, d]);
    expect(await count()).toBe('01110');
    await teams(admin, id, [a, c], [b, d]);
    expect(await count()).toBe('02210');
    expect((await inbox(b, 'teams_published', id)).at(-1)).toEqual({ title: 'Formazione cambiata', body: 'Questa volta giochi con Scuri.' });
    await teams(admin, id, [a, b, e], [c, d], { p_notify: false });
    expect(await count()).toBe('02210');
  });

  it('meno posti: chi resta fuori lo sa e lascia la squadra; piu\' posti: chi rientra lo sa', async () => {
    const { admin, players, leagueId } = await makeLeague(6);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(30), p_max_players: 6 });
    await going(id, ...players);
    await teams(admin, id, players.slice(0, 3), players.slice(3));
    await ok(edit(admin, id, { p_max_players: 4 }));
    const r = await roster(admin, id);
    for (const p of players.slice(4)) {
      expect(r.find((x) => x.member_id === p.memberId)).toMatchObject({ waitlisted: true, team: null });
      expect((await inbox(p, 'match_updated', id)).map((n) => n.title)).toContain('Sei in lista d\'attesa');
    }
    await ok(edit(admin, id, { p_max_players: 5 }));
    expect(await inbox(players[4], 'waitlist_promoted', id)).toHaveLength(1);
    expect(await inbox(players[5], 'waitlist_promoted', id)).toEqual([]);
  });

  it('la quota nuova arriva a chi gioca, prima della partita', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    await going(id, players[1]);
    await ok(admin.api.rpc('set_match_fee', { p_match: id, p_fee_cents: 650 }));
    expect((await inbox(players[1], 'match_updated', id)).map((n) => n.body)).toEqual(['6,50 € a testa.']);
    expect(await inbox(players[2], 'match_updated', id)).toEqual([]);
    await ok(edit(admin, id, { p_fee_cents: 700 }));
    expect((await inbox(players[2], 'match_updated', id)).map((n) => n.body)).toEqual(['Quota 7 € a testa.']);
  });

  it('chi riceve un permesso lo viene a sapere', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    void leagueId;
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'member' }));
    expect((await inbox(b, 'role_changed')).map((n) => n.title)).toEqual(['Ora organizzi anche tu']);
  });
});

describe('ospiti gia\' iscritti', () => {
  const withGuest = async () => {
    const league = await makeLeague(4);
    const { admin, players, leagueId, inviteCode } = league;
    const guest = await ok<string>(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Franco', p_role: 'ATT' }));
    const asGuest = { ...players[3], memberId: guest };
    const id = await makeMatch(admin, leagueId);
    const goal = { team: 'B', scorer_id: guest, assist_id: null, own_goal: false };
    await ok(saveResult(admin, id, players.slice(0, 2), [players[2], asGuest], [0, 1], [goal]) as any);
    for (const p of players.slice(0, 3)) await ok(ballot(p, id, [...players.slice(0, 3), asGuest], (t) => (t === asGuest ? 8 : 6)));
    const franco = await signUp('Franco', 'ATT');
    await ok(franco.api.rpc('join_league', { p_code: inviteCode }));
    franco.memberId = (await ok<any>(franco.api.from('league_members').select().eq('user_id', franco.userId).single())).id;
    return { ...league, guest, id, franco };
  };
  const statsOf = async (p: Player, leagueId: string) => (await ok<any[]>(p.api.rpc('get_league_stats', { p_league: leagueId }))).find((s) => s.member_id === p.memberId);

  it('i voti che l\'ospite aveva dato restano leggibili dopo l\'unione', async () => {
    const { admin, players, guest, id, franco } = await withGuest();
    // un ospite non vota dall'app: le sue schede arrivano da una partita caricata a mano
    await sql("update public.matches set vote_visibility = 'everyone' where id = $1", [id]);
    await sql("insert into public.ballots (match_id, voter_id, request_id, visibility) values ($1, $2, gen_random_uuid(), 'everyone')", [id, guest]);
    await sql('insert into public.votes (match_id, voter_id, target_id, score) values ($1, $2, $3, 7)', [id, guest, players[0].memberId]);
    const given = async (voter: string) => (await ok<any[]>(players[1].api.rpc('get_match_votes', { p_match: id }))).filter((v) => v.voter_id === voter);
    expect(await given(guest)).toHaveLength(1);
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: franco.memberId }));
    expect(await given(franco.memberId)).toEqual([{ voter_id: franco.memberId, target_id: players[0].memberId, score: 7 }]);
  });

  it('chi e\' entrato con il codice della lega puo\' ancora riscattare il suo profilo', async () => {
    const { admin, leagueId, guest, id, franco } = await withGuest();
    // una semplice risposta bastava a bloccare tutto
    const next = await makeMatch(admin, leagueId, { p_starts_at: inHours(40) });
    await ok(franco.api.rpc('respond_to_match', { p_match: next, p_response: 'out' }));
    await ok(admin.api.rpc('respond_to_match', { p_match: next, p_response: 'going', p_member: guest }));
    const code = await ok<string>(admin.api.rpc('create_guest_claim', { p_member: guest }));
    await ok(franco.api.rpc('join_league', { p_code: code }));
    expect(await statsOf(franco, leagueId)).toMatchObject({ played: 1, goals: 1, wins: 1, avg_rating: 8, mvps: 1 });
    expect(await sql('select 1 from public.league_members where id = $1', [guest])).toEqual([]);
    expect((await roster(admin, id)).map((r) => r.member_id)).toContain(franco.memberId);
    // la risposta data di persona vale piu' di quella segnata per l'ospite
    expect(await roster(admin, next)).toEqual([expect.objectContaining({ member_id: franco.memberId, response: 'out' })]);
  });

  it('l\'amministratore li unisce, ma non se risultano in campo insieme', async () => {
    const { admin, players, leagueId, guest, franco } = await withGuest();
    expect(await refused(players[1].api.rpc('merge_guest', { p_guest: guest, p_member: franco.memberId }))).toBe('not_allowed');
    expect(await refused(admin.api.rpc('merge_guest', { p_guest: guest, p_member: players[1].memberId }))).toBe('same_match');
    expect(await refused(admin.api.rpc('merge_guest', { p_guest: players[1].memberId, p_member: franco.memberId }))).toBe('not_guest');
    const other = await makeLeague(1);
    expect(await refused(admin.api.rpc('merge_guest', { p_guest: guest, p_member: other.admin.memberId }))).toBe('not_member');
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: franco.memberId }));
    expect(await statsOf(franco, leagueId)).toMatchObject({ played: 1, goals: 1, avg_rating: 8 });
    const log = await ok<any[]>(admin.api.from('audit_log').select().eq('league_id', leagueId).eq('action', 'guest_merged'));
    expect(log[0].details).toEqual({ member_id: franco.memberId, guest: 'Franco' });
  });

  it('a votazione aperta il nuovo titolare trova la sua scheda da fare, e i voti ricevuti restano', async () => {
    const { admin, players, leagueId, guest, franco } = await withGuest();
    const four = [...players.slice(0, 3), { ...franco, memberId: guest }];
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, four.slice(0, 2), four.slice(2), [0, 0]) as any);
    for (const p of four.slice(0, 2)) await ok(ballot(p, id, four, () => 7));
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: franco.memberId }));
    const now = [...players.slice(0, 3), franco];
    await ok(ballot(players[2], id, now, () => 7));
    expect((await getMatch(admin, id)).status).toBe('voting');
    await ok(ballot(franco, id, now, () => 7));
    expect((await getMatch(admin, id)).status).toBe('closed');
    expect((await ratings(admin, id)).get(franco.memberId)).toMatchObject({ rating: 7, votes_count: 3 });
  });

  it('i premi di una stagione gia\' archiviata seguono il giocatore', async () => {
    const { admin, seasonId, guest, franco } = await withGuest();
    await ok(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Dopo' }));
    const scorer = async () => (await ok<any[]>(admin.api.rpc('get_season_awards', { p_season: seasonId }))).filter((a) => a.kind === 'top_scorer').map((a) => a.member_id);
    expect(await scorer()).toEqual([guest]);
    await ok(admin.api.rpc('merge_guest', { p_guest: guest, p_member: franco.memberId }));
    expect(await scorer()).toEqual([franco.memberId]);
  });
});

describe('date, stagioni, servizio', () => {
  it('rifiuta una partita oltre un anno, creandola o spostandola', async () => {
    const { admin, leagueId } = await makeLeague(1);
    const far = inHours(24 * 400);
    expect(await refused(admin.api.rpc('create_match', { p_id: uuid(), p_league: leagueId, p_starts_at: far, p_duration: 60, p_venue: 'X', p_address: null, p_max_players: 10, p_notes: null }))).toBe('too_far');
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    expect(await refused(edit(admin, id, { p_starts_at: far }) as any)).toBe('too_far');
    expect(await refused(edit(admin, id, { p_starts_at: inHours(-24 * 40) }) as any)).toBe('too_old');
  });

  it('non archivia la stagione se manca un risultato', async () => {
    const { admin, players, leagueId, seasonId } = await makeLeague(4);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(-20) });
    const future = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    const close = () => admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Nuova' });
    expect(await refused(close())).toBe('result_missing');
    await ok(admin.api.rpc('cancel_match', { p_match: id, p_reason: null }));
    await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => 7);
    await ok(close());
    expect((await getMatch(admin, id)).season_id).toBe(seasonId);
    expect((await getMatch(admin, future)).season_id).not.toBe(seasonId);
  });

  it('gli errori dei telefoni si raccolgono senza che nessuno li legga dall\'app, e con un tetto', async () => {
    const p = await signUp('Nino');
    for (let i = 0; i < 25; i++) await ok(p.api.rpc('report_error', { p_message: `errore ${i}`, p_stack: 'x'.repeat(9000), p_app: 'web 1.0.0' }));
    const rows = await sql('select length(stack) n from public.client_errors where user_id = $1', [p.userId]);
    expect(rows).toHaveLength(20);
    expect(rows[0].n).toBe(4000);
    expect(await refused(p.api.from('client_errors').select())).toBe('42501');
  });

  it('il registro dei lavori periodici non cresce all\'infinito', async () => {
    const [job] = await sql("select command from cron.job where jobname = 'terzo-tempo-pulizia'");
    await sql("insert into cron.job_run_details (jobid, runid, command, status, start_time) values (1, -1, 'vecchio', 'succeeded', now() - interval '3 days'), (1, -2, 'recente', 'succeeded', now() - interval '1 day')");
    await sql(job.command);
    expect((await sql('select command from cron.job_run_details where runid < 0')).map((r) => r.command)).toEqual(['recente']);
    await sql('delete from cron.job_run_details where runid < 0');
  });

  it('ricalcolare gli XP da capo non cambia niente, e la nuova stagione riparte fra 60 e dove si era arrivati', async () => {
    const { admin, players, leagueId, seasonId } = await makeLeague(4);
    const votes = [7, 5.5, 9, 6, 8.5, 6.5];
    for (const [i, v] of votes.entries()) await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => v, [], 200 - i * 24);
    const read = () => sql('select r.match_id, r.member_id, r.overall_after, r.season_overall_after, r.xp from public.match_ratings r join public.matches m on m.id = r.match_id where m.league_id = $1 order by m.starts_at, r.member_id', [leagueId]);
    const was = await read();
    await sql('select private.recompute_overalls($1)', [leagueId]);
    expect(await read()).toEqual(was);
    expect(was.every((r) => r.overall_after === r.season_overall_after)).toBe(true);
    await ok(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Dopo' }));
    await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => 7, [], 2);
    // le pagelle della stagione chiusa restano come erano, e la catena continua da un punto piu' basso
    expect((await read()).slice(0, was.length)).toEqual(was);
    const last = await sql('select member_id, overall_before, overall_after, season_overall_after from public.match_ratings where match_id = (select id from public.matches where league_id = $1 order by starts_at desc limit 1)', [leagueId]);
    for (const r of last) {
      const end = Number(was.filter((w) => w.member_id === r.member_id).at(-1)!.overall_after);
      expect(Number(r.overall_before)).toBe(Math.round(60 + 0.5 * (end - 60)));
      expect(r.season_overall_after).toBe(r.overall_after);
    }
  });
});
