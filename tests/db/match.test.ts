import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, getMatch, inHours, lineup, makeLeague, makeMatch, ok, playMatch, refused, saveResult, sql, uuid } from './helpers';

afterAll(() => db.end());
const roster = (p: any, id: string) => ok<any[]>(p.api.from('roster_view').select().eq('match_id', id));

describe('convocazioni e squadre', () => {
  it('riempie i posti, mette in lista d\'attesa e ripesca il primo quando si libera un posto', async () => {
    const { admin, players, leagueId } = await makeLeague(6);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 4 });
    for (const p of players) await ok(p.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    let r = await roster(admin, id);
    expect(r.filter((x) => x.in_squad)).toHaveLength(4);
    expect(r.filter((x) => x.waitlisted).map((x) => x.member_id).sort()).toEqual([players[4].memberId, players[5].memberId].sort());

    await ok(players[1].api.rpc('respond_to_match', { p_match: id, p_response: 'out' }));
    r = await roster(admin, id);
    expect(r.find((x) => x.member_id === players[4].memberId).in_squad).toBe(true);
    expect(r.find((x) => x.member_id === players[5].memberId).waitlisted).toBe(true);
    const promoted = await ok<any[]>(players[4].api.from('notifications').select().eq('kind', 'waitlist_promoted'));
    expect(promoted).toHaveLength(1);
    const dropped = await ok<any[]>(admin.api.from('notifications').select().eq('kind', 'player_dropped'));
    expect(dropped[0].title).toBe('Bruno ha dato forfait');
    // chi rientra va in coda, non al posto di prima
    await ok(players[1].api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    expect((await roster(admin, id)).find((x) => x.member_id === players[1].memberId).slot).toBe(6);
  });

  it('dieci conferme nello stesso istante non superano i posti', async () => {
    const { admin, players, leagueId } = await makeLeague(10);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20), p_max_players: 5 });
    await Promise.all(players.map((p) => ok(p.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }))));
    const r = await roster(admin, id);
    expect(r.filter((x) => x.in_squad)).toHaveLength(5);
    expect(new Set(r.map((x) => x.slot)).size).toBe(10);
  });

  it('salva le squadre, blocca chi non c\'e\' e toglie dalla squadra chi si ritira', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a, b, c, d] = players;
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    for (const p of [a, b, c]) await ok(p.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    const base = { p_match: id, p_version: 1, p_name_a: 'Chiari', p_name_b: 'Scuri' };
    expect(await refused(admin.api.rpc('save_teams', { ...base, p_team_a: [a.memberId, d.memberId], p_team_b: [b.memberId] }))).toBe('not_going');
    expect(await refused(admin.api.rpc('save_teams', { ...base, p_team_a: [a.memberId], p_team_b: [a.memberId] }))).toBe('both_teams');
    await ok(admin.api.rpc('save_teams', { ...base, p_team_a: [a.memberId, b.memberId], p_team_b: [c.memberId], p_roles: { [b.memberId]: 'POR' } }));
    expect((await roster(admin, id)).find((x) => x.member_id === b.memberId)).toMatchObject({ team: 'A', played_role: 'POR' });
    await ok(b.api.rpc('respond_to_match', { p_match: id, p_response: 'out' }));
    expect((await roster(admin, id)).find((x) => x.member_id === b.memberId).team).toBeNull();
  });

  it('due organizzatori modificano insieme: il secondo viene avvisato, niente si perde', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    const edit = (venue: string) => ({ p_match: id, p_version: 1, p_starts_at: inHours(21), p_duration: 60, p_venue: venue, p_address: null, p_max_players: 10, p_notes: null });
    const res = await Promise.all([admin.api.rpc('update_match', edit('Uno')), b.api.rpc('update_match', edit('Due'))]);
    const failed = res.filter((r) => r.error);
    expect(failed).toHaveLength(1);
    expect(failed[0].error!.hint).toBe('version_conflict');
    expect((await getMatch(admin, id)).version).toBe(2);
  });

  it('quote: chi organizza segna i pagamenti, i conti sommano solo le partite giocate', async () => {
    const { admin, players: [a, b, c, d], leagueId } = await makeLeague(4);
    const { leagueId: other, admin: stranger } = await makeLeague(1);
    const one = await makeMatch(admin, leagueId, { p_fee_cents: 600 });
    const two = await makeMatch(admin, leagueId, { p_starts_at: inHours(-30) });
    await makeMatch(admin, leagueId, { p_starts_at: inHours(24), p_fee_cents: 900 });
    await ok(saveResult(admin, one, [a, b], [c, d], [1, 0]));
    await ok(saveResult(admin, two, [a, b], [c, d], [2, 2]));
    // la quota puo' arrivare dopo il risultato
    await ok(admin.api.rpc('set_match_fee', { p_match: two, p_fee_cents: 550 }));
    const debts = (p = b, league = leagueId) => p.api.rpc('get_debts', { p_league: league });
    expect(await ok(debts())).toHaveLength(4);
    expect((await ok<any[]>(debts())).find((x) => x.member_id === c.memberId)).toMatchObject({ matches: 2, cents: 1150 });

    await ok(admin.api.rpc('set_paid', { p_match: one, p_members: [a.memberId, c.memberId], p_paid: true }));
    expect((await roster(b, one)).filter((x) => x.paid_at).map((x) => x.member_id).sort()).toEqual([a.memberId, c.memberId].sort());
    await ok(admin.api.rpc('set_paid', { p_match: one, p_members: [a.memberId], p_paid: false }));
    expect((await ok<any[]>(debts())).find((x) => x.member_id === a.memberId).cents).toBe(1150);
    // una correzione del risultato non fa dimenticare chi ha pagato
    await ok(saveResult(admin, one, [a, b], [c, d], [3, 0]));
    expect((await roster(b, one)).find((x) => x.member_id === c.memberId).paid_at).toBeTruthy();
    await ok(admin.api.rpc('settle_debts', { p_member: a.memberId }));
    expect((await ok<any[]>(debts())).map((x) => x.member_id)).not.toContain(a.memberId);

    // solo chi organizza segna, solo chi e' nella lega guarda
    expect(await refused(b.api.rpc('set_paid', { p_match: one, p_members: [b.memberId], p_paid: true }))).toBe('not_allowed');
    expect(await refused(b.api.rpc('set_match_fee', { p_match: one, p_fee_cents: 1 }))).toBe('not_allowed');
    expect(await refused(b.api.rpc('settle_debts', { p_member: b.memberId }))).toBe('not_allowed');
    expect(await refused(debts(stranger))).toBe('not_member');
    expect(await refused(stranger.api.rpc('set_paid', { p_match: one, p_members: [b.memberId], p_paid: true }))).toBe('not_member');
    expect(await refused(b.api.from('match_participants').update({ paid_at: new Date().toISOString() }).eq('member_id', b.memberId))).toBe('42501');
    expect(await refused(admin.api.rpc('set_match_fee', { p_match: one, p_fee_cents: -5 }))).toBe('23514');
    expect(await ok(stranger.api.rpc('get_debts', { p_league: other }))).toEqual([]);
  });

  it('la quota passa alle ripetizioni', async () => {
    const { admin, leagueId } = await makeLeague(1);
    await makeMatch(admin, leagueId, { p_starts_at: inHours(24), p_repeat_weeks: 1, p_fee_cents: 700 });
    await sql('update public.match_series set first_date = first_date + 2 where league_id = $1', [leagueId]);
    await sql('select private.generate_series_matches()');
    const all = await ok<any[]>(admin.api.from('matches').select('fee_cents').eq('league_id', leagueId));
    expect(all.map((m) => m.fee_cents)).toEqual([700, 700]);
  });

  it('creare due volte la stessa partita (rete caduta) ne produce una sola', async () => {
    const { admin, leagueId } = await makeLeague(1);
    const id = uuid();
    const args = { p_id: id, p_league: leagueId, p_starts_at: inHours(20), p_duration: 60, p_venue: 'X', p_address: null, p_max_players: 10, p_notes: null };
    await ok(admin.api.rpc('create_match', args));
    await ok(admin.api.rpc('create_match', args));
    expect(await ok<any[]>(admin.api.from('matches').select().eq('league_id', leagueId))).toHaveLength(1);
  });

  it('«cambia le prossime» e «ferma le ripetizioni» valgono anche per la partita gia\' in calendario', async () => {
    const { admin, leagueId } = await makeLeague(1);
    // alle 23 l'ora in piu' aggiunta qui sotto cambierebbe giorno, e il confronto dei giorni della settimana non reggerebbe
    const lateEvening = new Date().toLocaleString('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }) === '23';
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(lateEvening ? 23 : 24), p_repeat_weeks: 1 });
    const { series_id } = await getMatch(admin, id);
    // il giorno della partita quella della settimana dopo esiste gia'
    await sql(`update public.matches set starts_at = starts_at - interval '1 day', occurrence_date = occurrence_date - 1 where id = $1`, [id]);
    await sql('update public.match_series set first_date = first_date - 1 where id = $1', [series_id]);
    await sql(`update public.matches set starts_at = starts_at + interval '1 hour' where id = $1`, [id]);
    await sql('select private.run_jobs()');
    const list = () => ok<any[]>(admin.api.from('matches').select().eq('series_id', series_id).order('starts_at'));
    let all = await list();
    expect(all).toHaveLength(2);
    const plus = (iso: string, h: number) => new Date(new Date(iso).getTime() + h * 3_600_000).toISOString();
    const m = await getMatch(admin, id);
    // la settimana dopo c'e' gia' qualcuno messo in campo: con un altro numero di giocatori quei posti non valgono piu'
    await sql("update public.matches set formation = '2-1-1' where id = $1", [all[1].id]);
    await sql("insert into public.match_participants (match_id, member_id, league_id, response, going_since, spot) values ($1, $2, $3, 'going', now(), 1)", [all[1].id, admin.memberId, leagueId]);
    await ok(admin.api.rpc('update_match', {
      p_match: id, p_version: m.version, p_starts_at: plus(m.starts_at, 24), p_duration: 90, p_venue: 'Campo nuovo', p_address: null, p_max_players: 12, p_notes: 'Portate le maglie', p_whole_series: true,
    }));
    await sql('select private.run_jobs()');
    all = await list();
    expect(all).toHaveLength(2);
    expect(all.map((x) => [x.venue, x.duration_min, x.max_players, x.notes])).toEqual(Array(2).fill(['Campo nuovo', 90, 12, 'Portate le maglie']));
    expect(all[1].formation).toBeNull();
    expect((await sql('select spot from public.match_participants where match_id = $1', [all[1].id])).map((r) => r.spot)).toEqual([null]);
    const local = (s: string) => new Date(s).toLocaleString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', hour: '2-digit', minute: '2-digit' });
    expect(local(all[1].starts_at)).toBe(local(all[0].starts_at));
    await ok(admin.api.rpc('cancel_match', { p_match: id, p_reason: 'Campo chiuso', p_stop_series: true }));
    expect((await list()).map((x) => x.status)).toEqual(['cancelled', 'cancelled']);
  });

  it('una lega con dati guasti non blocca i lavori periodici delle altre', async () => {
    const broken = await makeLeague(1);
    const id = await makeMatch(broken.admin, broken.leagueId, { p_starts_at: inHours(24), p_repeat_weeks: 1 });
    const { series_id } = await getMatch(broken.admin, id);
    await sql('update public.match_series set first_date = first_date - 7, max_players = 99 where id = $1', [series_id]);
    const good = await makeLeague(1);
    const other = await makeMatch(good.admin, good.leagueId, { p_starts_at: inHours(24), p_repeat_weeks: 1 });
    const serie = (await getMatch(good.admin, other)).series_id;
    await sql('update public.match_series set first_date = first_date + 1 where id = $1', [serie]);
    await sql(`delete from public.matches where id in ($1, $2)`, [id, other]);
    await sql('select private.run_jobs()');
    expect(await ok<any[]>(good.admin.api.from('matches').select().eq('series_id', serie))).toHaveLength(1);
    await sql('delete from public.match_series where id = $1', [series_id]);
  });

  it('partite ricorrenti: stessa ora locale, nessun doppione, stop alla serie', async () => {
    const { admin, leagueId } = await makeLeague(1);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(24), p_repeat_weeks: 1 });
    const { series_id } = await getMatch(admin, id);
    // porta la serie indietro di una settimana: la prossima occorrenza entra nella finestra
    await sql(`update public.matches set starts_at = starts_at - interval '7 days', occurrence_date = occurrence_date - 7 where id = $1`, [id]);
    await sql('update public.match_series set first_date = first_date - 7 where id = $1', [series_id]);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    const all = await ok<any[]>(admin.api.from('matches').select().eq('series_id', series_id).order('starts_at'));
    expect(all).toHaveLength(2);
    const hour = (s: string) => new Date(s).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
    expect(hour(all[1].starts_at)).toBe(hour(all[0].starts_at));
    await ok(admin.api.rpc('cancel_match', { p_match: all[1].id, p_reason: 'Pioggia', p_stop_series: true }));
    await sql('select private.run_jobs()');
    expect(await ok<any[]>(admin.api.from('matches').select().eq('series_id', series_id))).toHaveLength(2);
    await ok(admin.api.rpc('restore_match', { p_match: all[1].id }));
    expect((await getMatch(admin, all[1].id)).status).toBe('scheduled');
  });
});

describe('risultato e pagelle', () => {
  it('rifiuta marcatori, assist e punteggi incoerenti senza salvare niente a meta\'', async () => {
    const { admin, players: [a, b, c, d], leagueId } = await makeLeague(4);
    const id = await makeMatch(admin, leagueId);
    const goal = (team: string, s: any, x: any = null, og = false) => ({ team, scorer_id: s.memberId, assist_id: x?.memberId ?? null, own_goal: og });
    const tryGoals = async (score: [number, number], goals: object[]) => refused(await saveResult(admin, id, [a, b], [c, d], score, goals) as any);
    expect(await tryGoals([1, 0], [goal('A', c)])).toBe('bad_scorer');
    expect(await tryGoals([1, 0], [goal('A', a, c)])).toBe('bad_assist');
    expect(await tryGoals([0, 0], [goal('A', a)])).toBe('too_many_goals');
    expect(await tryGoals([1, 0], [goal('A', a, null, true)])).toBe('bad_scorer');
    expect(await refused(await saveResult(admin, id, [], [a, b], [1, 0]) as any)).toBe('empty_team');
    expect(await refused(await saveResult(admin, id, [a, b], [b, c], [1, 0]) as any)).toBe('both_teams');
    const future = await makeMatch(admin, leagueId, { p_starts_at: inHours(4) });
    expect(await refused(await saveResult(admin, future, [a], [b], [1, 0]) as any)).toBe('not_played');
    expect((await getMatch(admin, id)).status).toBe('scheduled');
    expect(await sql('select 1 from public.goals where match_id = $1', [id])).toEqual([]);
    // gol normale con assist, autogol e un gol di cui nessuno ricorda l'autore
    await ok(saveResult(admin, id, [a, b], [c, d], [3, 0], [goal('A', a, b), goal('A', c, null, true)]) as any);
    const st = await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId }));
    const of = (p: any) => st.find((s) => s.member_id === p.memberId);
    expect(of(a)).toMatchObject({ played: 1, wins: 1, goals: 1, assists: 0, clean_sheets: 1 });
    expect(of(b)).toMatchObject({ goals: 0, assists: 1 });
    expect(of(c)).toMatchObject({ losses: 1, goals: 0, own_goals: 1, conceded: 3 });
  });

  it('applica nel database tutte le regole del voto', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const [a, b, c, d, e] = players; // e non gioca
    const four = [a, b, c, d];
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, [a, b], [c, d], [2, 1]) as any);
    const send = (p: any, votes: [any, number][]) => p.api.rpc('submit_ballot', { p_match: id, p_request: uuid(), p_votes: votes.map(([t, score]) => ({ member_id: t.memberId, score })) });
    expect(await refused(send(a, [[a, 10], [b, 6], [c, 6], [d, 6]]))).toBe('self_vote');
    expect(await refused(send(a, [[b, 6], [c, 6], [e, 6]]))).toBe('bad_target');
    expect(await refused(send(a, [[b, 6], [c, 6]]))).toBe('incomplete');
    expect(await refused(send(a, [[b, 6], [b, 7], [c, 6], [d, 6]]))).toBe('incomplete');
    for (const bad of [3.5, 10.5, 6.3, 0]) expect(await refused(send(a, [[b, bad], [c, 6], [d, 6]]))).toBe('bad_score');
    expect(await refused(ballot(e, id, players, () => 6))).toBe('not_player');

    const req = uuid();
    await ok(ballot(a, id, four, () => 7, req));
    await ok(ballot(a, id, four, () => 7, req)); // risposta persa e ritentata
    expect(await refused(ballot(a, id, four, () => 10))).toBe('already_voted');
    // il database rifiuta comunque, anche scavalcando le funzioni
    await expect(sql('insert into public.votes values ($1,$2,$2,6)', [id, a.memberId])).rejects.toThrow('no_self_vote');
    await expect(sql('insert into public.votes values ($1,$2,$3,6)', [id, a.memberId, b.memberId])).rejects.toThrow('duplicate key');
    await expect(sql('insert into public.votes values ($1,$2,$3,6)', [id, a.memberId, e.memberId])).rejects.toThrow('foreign key');
    await expect(sql('update public.votes set score = 6.3 where match_id = $1', [id])).rejects.toThrow('check');

    // voti illeggibili per tutti, medie nascoste finche' e' aperta
    for (const p of [admin, b]) {
      expect(await refused(p.api.from('votes').select())).toBe('42501');
      expect(await refused(p.api.from('ballots').select('request_id'))).toBe('42501');
      expect(await ok<any[]>(p.api.from('match_ratings').select().eq('match_id', id))).toEqual([]);
    }
    const status = await ok<any[]>(b.api.rpc('get_voting_status', { p_match: id }));
    expect(status.filter((s) => s.done).map((s) => s.member_id)).toEqual([a.memberId]);
    expect(status.filter((s) => s.i_must_vote)).toHaveLength(3);
    expect(await ok<any[]>(b.api.rpc('my_open_ballots'))).toMatchObject([{ match_id: id, missing: 3 }]);
    expect(await refused(admin.api.rpc('close_voting', { p_match: id }))).toBe('too_early');

    // l'ultimo voto chiude da solo
    await Promise.all([b, c, d].map((p) => ok(ballot(p, id, four, (t) => (t === a || t === c ? 8 : 6.5)))));
    expect((await getMatch(admin, id)).status).toBe('closed');
    const ratings = await ok<any[]>(b.api.from('match_ratings').select().eq('match_id', id));
    const of = (p: any) => ratings.find((r) => r.member_id === p.memberId);
    expect(of(a)).toMatchObject({ rating: 8, votes_count: 3, rank: 1, is_mvp: true, overall_before: 60, xp: { vote: 100, mvp: 15 } });
    expect(of(c)).toMatchObject({ rating: 7.67, rank: 2, is_mvp: false });
    expect(of(b)).toMatchObject({ rating: 6.67, rank: 3 });
    expect(of(d).rank).toBe(3);
    expect(await refused(ballot(d, id, four, () => 6))).toBe('voting_closed');
  });

  it('MVP ex aequo quando la media e\' uguale', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const id = await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 1], () => 7);
    const r = await ok<any[]>(admin.api.from('match_ratings').select().eq('match_id', id));
    expect(r.every((x) => x.is_mvp && x.rank === 1)).toBe(true);
  });

  it('chiusura automatica con schede mancanti, e senza voto se i votanti sono troppo pochi', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const [a, b, c, d, e] = players;
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, [a, b, e], [c, d], [2, 1]) as any);
    for (const p of [a, b, c]) await ok(ballot(p, id, players, () => 7));
    await sql(`update public.matches set voting_closes_at = now() - interval '1 minute' where id = $1`, [id]);
    await sql('select private.run_jobs()');
    const r = await ok<any[]>(admin.api.from('match_ratings').select().eq('match_id', id));
    expect(r).toHaveLength(5);
    expect(r.find((x) => x.member_id === d.memberId)).toMatchObject({ rating: 7, votes_count: 3 });
    // a, b, c hanno solo 2 voti: mostrarne la media svelerebbe chi ha votato cosa
    expect(r.find((x) => x.member_id === a.memberId)).toMatchObject({ rating: null, votes_count: 2, rank: null, is_mvp: false, xp: null, overall_after: 60 });
  });

  it('chi ha giocato e poi lascia la lega non blocca la votazione', async () => {
    const { admin, players, leagueId } = await makeLeague(5);
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, players.slice(0, 3), players.slice(3), [2, 1]) as any);
    await ok(players[4].api.rpc('leave_league', { p_league: leagueId }));
    for (const p of players.slice(0, 4)) await ok(ballot(p, id, players, () => 7));
    expect((await getMatch(admin, id)).status).toBe('closed');
  });

  it('correzioni: punteggio, giocatore aggiunto a votazione aperta, giocatore tolto dopo', async () => {
    const { admin, players, leagueId } = await makeLeague(6);
    const [a, b, c, d, e, f] = players;
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, [a, b], [c, d], [2, 1], [{ team: 'A', scorer_id: a.memberId, assist_id: null, own_goal: false }]) as any);
    await ok(ballot(a, id, [a, b, c, d], () => 7));
    // mancava e: ad a serve solo il suo voto, agli altri tutti
    await ok(saveResult(admin, id, [a, b, e], [c, d], [2, 1]) as any);
    const mine = (await ok<any[]>(a.api.rpc('get_voting_status', { p_match: id }))).filter((s) => s.i_must_vote);
    expect(mine.map((s) => s.member_id)).toEqual([e.memberId]);
    await ok(ballot(a, id, [a, e], () => 6));
    for (const p of [b, c, d, e]) await ok(ballot(p, id, [a, b, c, d, e], () => 7));
    expect((await getMatch(admin, id)).status).toBe('closed');

    // risultato corretto a pagelle chiuse: le medie restano, le statistiche cambiano
    await ok(saveResult(admin, id, [a, b, e], [c, d], [2, 3]) as any);
    let st = await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId }));
    expect(st.find((s) => s.member_id === a.memberId)).toMatchObject({ wins: 0, losses: 1, goals: 0, avg_rating: 7 });
    // e non c'era davvero: sparisce da numeri e pagelle, ma le medie degli altri non si muovono
    await ok(saveResult(admin, id, [a, b], [c, d], [2, 3]) as any);
    st = await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId }));
    expect(st.find((s) => s.member_id === e.memberId)).toBeUndefined();
    expect(await ok<any[]>(admin.api.from('match_ratings').select('member_id').eq('match_id', id))).toHaveLength(4);
    expect(st.find((s) => s.member_id === b.memberId)).toMatchObject({ avg_rating: 7 });
    const log = await ok<any[]>(f.api.from('audit_log').select().eq('match_id', id).order('id'));
    expect(log.map((l) => l.action)).toEqual(['result_saved', 'result_corrected', 'voting_closed', 'result_corrected', 'result_corrected']);
  });

  it('due telefoni inseriscono il risultato insieme: ne passa uno solo', async () => {
    const { admin, players: [a, b, c], leagueId } = await makeLeague(3);
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    const id = await makeMatch(admin, leagueId);
    const { version } = await getMatch(admin, id);
    const send = (p: any, s: number) => p.api.rpc('save_result', { p_match: id, p_version: version, p_request: uuid(), p_score_a: s, p_score_b: 0, p_lineup: lineup([a, b], [c]), p_goals: [] });
    const res = await Promise.all([send(admin, 1), send(b, 2)]);
    expect(res.filter((r) => !r.error)).toHaveLength(1);
    expect(res.find((r) => r.error)!.error.hint).toBe('version_conflict');
  });

  it('l\'amministratore riapre e annulla una scheda, lasciando traccia', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const id = await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => 7);
    await ok(admin.api.rpc('reopen_voting', { p_match: id, p_hours: 24 }));
    expect(await ok<any[]>(admin.api.from('match_ratings').select().eq('match_id', id))).toEqual([]);
    expect(await refused(admin.api.rpc('void_ballot', { p_match: id, p_voter: players[1].memberId, p_reason: ' ' }))).toBe('no_reason');
    await ok(admin.api.rpc('void_ballot', { p_match: id, p_voter: players[1].memberId, p_reason: 'voti invertiti' }));
    await ok(ballot(players[1], id, players, () => 9));
    const r = await ok<any[]>(admin.api.from('match_ratings').select().eq('match_id', id));
    expect(r.find((x) => x.member_id === players[0].memberId).rating).toBe(7.67);
    const log = await ok<any[]>(players[3].api.from('audit_log').select().eq('match_id', id).order('id'));
    expect(log.map((l) => l.action)).toEqual(['result_saved', 'voting_closed', 'voting_reopened', 'ballot_voided', 'voting_closed']);
  });
});
