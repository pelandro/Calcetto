import { afterAll, describe, expect, it } from 'vitest';
import { atNoon, db, getMatch, inHours, makeLeague, makeMatch, newClient, ok, password, playMatch, refused, saveResult, signUp, sql } from './helpers';

afterAll(() => db.end());

describe('overall, statistiche e stagioni', () => {
  it('gli XP si sommano in ordine di data, anche inserendo partite in ritardo', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a] = players;
    const votes = [8, 5, 7];
    const hoursAgo = [100, 10, 50]; // la seconda registrata e' in realta' l'ultima
    for (let i = 0; i < 3; i++)
      await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], (t) => (t === a ? votes[i] : 6), [], hoursAgo[i]);
    const h = await ok<any[]>(a.api.rpc('get_member_history', { p_member: a.memberId }));
    expect(h.map((x) => x.rating)).toEqual([8, 7, 5]);
    // una vittoria 1-0 da centrocampista jolly con le medie iniziali: +15 per esserci, e il voto contro il proprio livello
    expect(h[0]).toMatchObject({ overall_before: 60, xp: { vote: 100, played: 15, goals: 0, assists: 0 } });
    for (const x of h) {
      const { total, ...parts } = x.xp;
      expect(Object.values(parts as Record<string, number>).reduce((p, v) => p + v, 0)).toBe(total);
      expect(x.overall_after).toBeCloseTo(x.overall_before + total / 50, 5);
    }
    expect(h[1].xp.vote).toBe(Math.round(5 * (70 - h[1].overall_before)));
    expect(h[2].overall_after).toBeLessThan(h[1].overall_after);
    expect(h[2].overall_before).toBe(h[1].overall_after);
    const [s] = (await ok<any[]>(a.api.rpc('get_league_stats', { p_league: leagueId }))).filter((x) => x.member_id === a.memberId);
    expect(s).toMatchObject({ played: 3, rated: 3, last_rating: 5, form_avg: 6.67, form: [8, 7, 5], wins: 3, overall: h[2].overall_after });
  });

  it('gli XP di una partita: ruolo, gol, assist, gol subiti, limiti ed esordio', async () => {
    const xp = async (o: Record<string, unknown> = {}) => {
      const p = { overall: 70, rated: 9, rating: 7, role: 'ATT', goals: 0, assists: 0, conceded: 5, mvp: false, par: 5, ...o };
      const [r] = await sql('select private.match_xp($1, $2, $3, $4::public.player_role, $5, $6, $7, $8, $9) x', [p.overall, p.rated, p.rating, p.role, p.goals, p.assists, p.conceded, p.mvp, p.par]);
      return r.x as Record<string, number>;
    };
    expect(await xp()).toEqual({ vote: 0, played: 15, goals: 0, assists: 0, defense: 0, mvp: 0, debut: 0, limit: 0, total: 15 });
    expect(await xp({ rating: 7.5, goals: 2, assists: 1 })).toMatchObject({ vote: 25, goals: 16, assists: 5, total: 61 });
    // dove si segna il doppio, un gol vale la meta'
    expect(await xp({ goals: 2, par: 10 })).toMatchObject({ goals: 8 });
    const defense = await Promise.all(['POR', 'DIF', 'CEN', 'JOL', 'ATT'].map(async (role) => (await xp({ role, conceded: 2 })).defense));
    expect(defense).toEqual([36, 24, 9, 9, 0]);
    // subire piu' del solito non toglie niente
    expect((await xp({ role: 'POR', conceded: 12 })).defense).toBe(0);
    // quello che si fa in campo non supera 50; una partita sola sta fra -60 e +125
    expect(await xp({ goals: 9, mvp: true })).toMatchObject({ total: 65 });
    expect(await xp({ rating: 4 })).toMatchObject({ vote: -150, total: -60 });
    expect(await xp({ rating: 10, goals: 9 })).toMatchObject({ total: 125 });
    expect(await xp({ rated: 4 })).toMatchObject({ debut: 15, total: 30 });
    // il massimo e' 99
    expect(await xp({ overall: 98.9, rating: 10 })).toMatchObject({ total: 5 });
  });

  it('chi non ha giocato non ha statistiche ne\' Overall inventati', async () => {
    const { admin, leagueId } = await makeLeague(2);
    expect(await ok(admin.api.rpc('get_league_stats', { p_league: leagueId }))).toEqual([]);
  });

  it('cambiare ruolo non riscrive il passato', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [a] = players;
    await ok(a.api.from('profiles').update({ primary_role: 'POR' }).eq('id', a.userId));
    await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => 7, [], 20);
    await ok(a.api.from('profiles').update({ primary_role: 'ATT' }).eq('id', a.userId));
    await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 2], () => 6, [], 10);
    const s = (await ok<any[]>(a.api.rpc('get_league_stats', { p_league: leagueId }))).find((x) => x.member_id === a.memberId);
    expect(s.roles.POR).toMatchObject({ played: 1, clean_sheets: 1, avg_rating: 7, wins: 1 });
    expect(s.roles.ATT).toMatchObject({ played: 1, clean_sheets: 0, conceded: 2, avg_rating: 6 });
  });

  it('a ogni stagione nuova l\'Overall non torna a 60: riparte da quanto si valeva, e il vantaggio si accumula', async () => {
    const { admin, players, leagueId, seasonId } = await makeLeague(5);
    const [a, b, c, d, e] = players;
    const stats = async (season?: string) => await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId, ...(season && { p_season: season }) }));
    const overall = async (who: typeof a, season?: string) => Number((await stats(season)).find((s) => s.member_id === who.memberId)!.overall);
    const next = (from: number, end: number) => Math.round(60 + 0.5 * (end - 60) + 0.4 * (from - 60));
    let hoursAgo = 300;
    const play = (red: (typeof a)[]) => playMatch(admin, leagueId, [a, b], red, [1, 0], (t) => (t === a ? 10 : 6), [], (hoursAgo -= 5));

    for (let i = 0; i < 6; i++) await play([c, d]);
    const endA = await overall(a), endD = await overall(d);
    const second = await ok<string>(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Seconda' }));
    // si vede subito, prima ancora di giocare: chi andava forte riparte piu' in alto di chi no, ma non da dov'era
    const startA = next(60, endA), startD = next(60, endD);
    expect([await overall(a), await overall(d)]).toEqual([startA, startD]);
    expect(startA).toBeGreaterThan(startD);
    expect(startA).toBeLessThan(endA);
    expect(await overall(a, seasonId)).toBe(endA);
    expect(await stats(second)).toEqual([]);

    // nella seconda stagione D non gioca: tiene la partenza ma perde un decimo del vantaggio
    for (let i = 0; i < 6; i++) await play([c, e]);
    const h = await ok<any[]>(a.api.rpc('get_member_history', { p_member: a.memberId }));
    const first = h.find((x) => x.season_id === second);
    expect(first.overall_before).toBe(startA);
    const endA2 = await overall(a, second);
    expect(await overall(a)).toBe(endA2);
    const third = await ok<string>(admin.api.rpc('close_season', { p_season: second, p_new_name: 'Terza' }));
    const thirdA = next(startA, endA2);
    expect([await overall(a), await overall(d)]).toEqual([thirdA, next(startD, startD)]);
    // due stagioni alte: la terza parte piu' in alto della seconda
    expect(thirdA).toBeGreaterThan(startA);

    const before = await sql('select * from private.season_starts order by season_id, member_id');
    await sql('select private.recompute_overalls($1)', [leagueId]);
    expect(await sql('select * from private.season_starts order by season_id, member_id')).toEqual(before);
    expect(await stats(third)).toEqual([]);
  });

  it('chiude la stagione, assegna i premi, azzera le classifiche e conserva la carriera', async () => {
    const { admin, players, leagueId, seasonId } = await makeLeague(4, { ranking_min_matches: 1 });
    const [a, b, c] = players;
    const g = (p: any, x: any = null) => ({ team: 'A', scorer_id: p.memberId, assist_id: x?.memberId ?? null, own_goal: false });
    const id = await playMatch(admin, leagueId, [a, b], [c, players[3]], [3, 0], (t) => (t === a ? 8 : 6), [g(a, b), g(a), g(b)]);
    const future = await makeMatch(admin, leagueId, { p_starts_at: inHours(30) });
    const open = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, open, [a, b], [c], [0, 0]) as any);
    expect(await refused(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: '2027/28' }))).toBe('voting_open');
    await ok(admin.api.rpc('cancel_match', { p_match: open, p_reason: 'errore' }));

    const next = await ok<string>(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: '2027/28' }));
    const awards = await ok<any[]>(b.api.rpc('get_season_awards', { p_season: seasonId }));
    const who = (k: string) => awards.filter((x) => x.kind === k).map((x) => x.member_id);
    expect(who('best_player')).toEqual([a.memberId]);
    expect(who('top_scorer')).toEqual([a.memberId]);
    expect(who('top_assist')).toEqual([b.memberId]);
    expect(who('most_present')).toHaveLength(4);
    expect(who('best_keeper')).toEqual([]);
    expect((await getMatch(admin, future)).season_id).toBe(next);
    expect(await ok(admin.api.rpc('get_league_stats', { p_league: leagueId, p_season: next }))).toEqual([]);
    const career = await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId }));
    expect(career.find((s) => s.member_id === a.memberId)).toMatchObject({ goals: 2, mvps: 1 });

    // un errore scoperto a stagione archiviata si corregge e i premi seguono
    await ok(saveResult(admin, id, [a, b], [c, players[3]], [3, 0], [g(b), g(b), g(b)]) as any);
    const fixed = await ok<any[]>(b.api.rpc('get_season_awards', { p_season: seasonId }));
    expect(fixed.filter((x) => x.kind === 'top_scorer').map((x) => x.member_id)).toEqual([b.memberId]);
    expect(await refused(admin.api.rpc('close_season', { p_season: seasonId, p_new_name: 'x' }))).toBe('already_closed');
  });

  it('annullare una partita votata la toglie da statistiche e Overall; ripristinarla la rimette', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const id = await playMatch(admin, leagueId, players.slice(0, 2), players.slice(2), [1, 0], () => 7);
    await ok(admin.api.rpc('cancel_match', { p_match: id, p_reason: 'doppione' }));
    expect(await ok(admin.api.rpc('get_league_stats', { p_league: leagueId }))).toEqual([]);
    await ok(admin.api.rpc('restore_match', { p_match: id }));
    expect((await ok<any[]>(admin.api.rpc('get_league_stats', { p_league: leagueId })))[0]).toMatchObject({ rated: 1, last_rating: 7 });
  });
});

describe('sincronizzazione e notifiche', () => {
  it('avvisa in tempo reale gli altri telefoni della lega, e solo quelli', async () => {
    const { admin, players: [, b], leagueId } = await makeLeague(2);
    const stranger = await signUp('Spia');
    const heard: string[] = [];
    const listen = (p: any, name: string) => new Promise<string>((resolve) => {
      p.api.channel(`league:${leagueId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => heard.push(name))
        .subscribe((s: string) => { if (s !== 'CLOSED') resolve(s); });
    });
    for (const p of [b, stranger]) await p.api.realtime.setAuth((await p.api.auth.getSession()).data.session!.access_token);
    expect(await listen(b, 'amico')).toBe('SUBSCRIBED');
    expect(await listen(stranger, 'spia')).not.toBe('SUBSCRIBED');
    await makeMatch(admin, leagueId, { p_starts_at: inHours(9) });
    for (let i = 0; i < 40 && !heard.length; i++) await new Promise((r) => setTimeout(r, 100));
    expect(heard).toEqual(['amico']);
    await b.api.removeAllChannels(); await stranger.api.removeAllChannels();
  });

  it('crea le notifiche giuste, rispetta le preferenze e non ripete i promemoria', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    for (const p of [b, c]) await ok(p.api.rpc('register_push_token', { p_token: `telefono-${p.userId}`, p_platform: 'ios' }));
    await ok(c.api.from('notification_prefs').update({ match_new: false }).eq('user_id', c.userId));
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    const push = async (p: any) => (await sql('select push_state from public.notifications where user_id = $1 and match_id = $2 and kind = $3', [p.userId, id, 'match_created'])).map((r) => r.push_state);
    expect(await push(b)).toEqual(['pending']);
    expect(await push(c)).toEqual(['skipped']); // resta nella casella, ma non suona
    expect(await push(admin)).toEqual([]); // chi crea non si avvisa da solo

    await ok(b.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    await sql(`update public.matches set created_at = now() - interval '1 day' where id = $1`, [id]);
    await atNoon(leagueId);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    const reminded = async (p: any, kind: string) => ok<any[]>(p.api.from('notifications').select('title').eq('kind', kind));
    expect(await reminded(b, 'rsvp_reminder')).toHaveLength(0);
    expect(await reminded(c, 'rsvp_reminder')).toHaveLength(1);
    await sql(`update public.matches set starts_at = now() + interval '2 hours' where id = $1`, [id]);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    expect(await reminded(b, 'match_reminder')).toHaveLength(1);
    expect(await reminded(c, 'match_reminder')).toHaveLength(0);
    // nessuno legge le notifiche altrui
    expect((await ok<any[]>(c.api.from('notifications').select('user_id'))).every((n) => n.user_id === c.userId)).toBe(true);
    await sql(`update public.notifications set push_state = 'skipped' where push_state = 'pending'`);
  });

  it('sollecita solo chi non ha votato', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, players.slice(0, 2), players.slice(2), [1, 0]) as any);
    await ok(players[1].api.rpc('submit_ballot', { p_match: id, p_request: crypto.randomUUID(), p_votes: players.filter((p) => p !== players[1]).map((p) => ({ member_id: p.memberId, score: 7 })) }));
    await sql(`update public.matches set voting_opened_at = now() - interval '20 hours', voting_closes_at = now() + interval '3 hours' where id = $1`, [id]);
    // a qualunque ora giri il test, nella lega e' mezzogiorno passato: di notte i solleciti aspettano
    await sql(`update public.leagues set timezone = (select name from pg_timezone_names where name like 'Etc/%' and (now() at time zone name)::time between '12:00' and '13:00' limit 1) where id = $1`, [leagueId]);
    await sql('select private.run_jobs()'); await sql('select private.run_jobs()');
    const n = await sql(`select user_id from public.notifications where match_id = $1 and kind = 'voting_reminder'`, [id]);
    expect(n.map((x) => x.user_id).sort()).toEqual([players[0], players[2], players[3]].map((p) => p.userId).sort());
  });

  it('gestisce l\'esito delle push: elimina i telefoni spariti e ritenta i momenti storti', async () => {
    const p = await signUp('Push');
    const tokens = [`uno-${p.userId}`, `due-${p.userId}`];
    for (const t of tokens) await ok(p.api.rpc('register_push_token', { p_token: t, p_platform: 'android' }));
    // gli indirizzi veri di Apple e di Google entrano, quello che non lo e' no
    const apple = p.userId.replaceAll('-', '').repeat(2);
    const google = `${p.userId}:APA91b_${'x'.repeat(140)}`;
    for (const t of [apple, google]) {
      await ok(p.api.rpc('register_push_token', { p_token: t, p_platform: 'ios' }));
      await ok(p.api.rpc('unregister_push_token', { p_token: t }));
    }
    for (const t of ['ExponentPushToken[abc]', 'corto', 'con spazi dentro']) expect(await refused(p.api.rpc('register_push_token', { p_token: t, p_platform: 'ios' }))).toBe('23514');
    const [n] = await sql(`insert into public.notifications (user_id, kind, title, body, push_state, push_attempts) values ($1,'match_created','t','b','sent',1) returning id`, [p.userId]);
    let req = 900_000_000 + Math.floor(Math.random() * 1e8);
    const respond = async (status: number | null, ...errors: (string | null)[]) => {
      await sql(`update public.notifications set push_state = 'sent' where id = $1`, [n.id]);
      const to = tokens.slice(0, Math.max(1, errors.length));
      await sql('insert into private.push_batches (request_id, tokens, notification_ids) values ($1,$2,$3)', [++req, to, to.map(() => n.id)]);
      const data = errors.map((e) => (e ? { status: 'error', details: { error: e } } : { status: 'ok' }));
      await sql('insert into net._http_response (id, status_code, content) values ($1,$2,$3)', [req, status, JSON.stringify({ data })]);
      await sql('select private.collect_push_results()');
      return (await sql('select push_state from public.notifications where id = $1', [n.id]))[0].push_state;
    };
    const left = async () => (await sql('select token from public.push_tokens where user_id = $1 order by token', [p.userId])).map((r) => r.token);
    // il cron puo' riprendere subito in mano quello da ritentare
    expect(await respond(503)).toMatch(/pending|sent/);
    expect(await respond(200, 'Retry', 'Retry')).toMatch(/pending|sent/);
    // uno dei due telefoni l'ha ricevuto: non si rispedisce
    expect(await respond(200, null, 'Retry')).toBe('sent');
    expect(await respond(200, 'Failed', 'Failed')).toBe('failed');
    expect(await left()).toEqual([tokens[1], tokens[0]]);
    expect(await respond(200, 'DeviceNotRegistered', null)).toBe('sent');
    expect(await left()).toEqual([tokens[1]]);
  });

  it('la sessione resta valida sullo stesso account da due dispositivi', async () => {
    const { players: [a], leagueId } = await makeLeague(1);
    const second = newClient();
    await ok(second.auth.signInWithPassword({ email: a.email, password }) as any);
    const id = await makeMatch(a, leagueId, { p_starts_at: inHours(9) });
    expect((await ok<any>(second.from('matches').select().eq('id', id).single())).venue).toBe('Campo Test');
  });
});
