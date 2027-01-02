import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, inHours, makeLeague, makeMatch, ok, refused, saveResult, sql, type Player } from './helpers';

afterAll(() => db.end());

const inbox = (p: Player, kind: string) => ok<{ title: string; body: string }[]>(p.api.from('notifications').select('title, body').eq('kind', kind).order('created_at'));
/** A qualunque ora giri il test, nella lega sono le `hour` passate. */
const atHour = (leagueId: string, hour: string) =>
  sql(`update public.leagues set timezone = (select name from pg_timezone_names where name like 'Etc/%' and date_trunc('hour', now() at time zone name)::time = $2::time limit 1) where id = $1`, [leagueId, hour]);
const jobs = async () => { await sql('select private.run_jobs()'); await sql('select private.run_jobs()'); };

describe('pagelle da fare', () => {
  const opened = async (hours = 24) => {
    const league = await makeLeague(4, { voting_hours: hours, voting_min_hours: 0 });
    const id = await makeMatch(league.admin, league.leagueId);
    await ok(saveResult(league.admin, id, league.players.slice(0, 2), league.players.slice(2), [1, 0]) as any);
    return { ...league, id };
  };
  const ago = (id: string, h: number) => sql(`update public.matches set voting_opened_at = voting_opened_at - make_interval(hours => $2), voting_closes_at = voting_closes_at - make_interval(hours => $2) where id = $1`, [id, h]);

  it('appena salvato il risultato chi ha giocato sa cosa fare ed entro quando', async () => {
    const { players } = await opened();
    for (const p of players) {
      const [n] = await inbox(p, 'voting_open');
      expect(n.title).toBe('Pagelle da fare');
      expect(n.body).toMatch(/ 1-0 .*Vota i tuoi compagni entro \S+ \d+ \S+ alle \d\d:\d\d\.$/);
    }
  });

  it('due solleciti, con quanti voti mancano, solo a chi deve ancora votare e mai due volte', async () => {
    const { players, leagueId, id } = await opened();
    await atHour(leagueId, '12:00');
    await jobs();
    expect(await inbox(players[0], 'voting_reminder')).toEqual([]);
    await ok(ballot(players[1], id, players, () => 7) as any);
    await ago(id, 13);
    await jobs();
    await ago(id, 6);
    await jobs();
    expect(await inbox(players[1], 'voting_reminder')).toEqual([]);
    const sent = await inbox(players[0], 'voting_reminder');
    expect(sent.map((n) => n.title)).toEqual(['Mancano i tuoi voti', 'Ultime ore per votare']);
    expect(sent[0].body).toMatch(/^Ti mancano 3 compagni\. Si chiude /);
  });

  it('di notte tace: arriva la mattina', async () => {
    const { players, leagueId, id } = await opened();
    await atHour(leagueId, '03:00');
    await ago(id, 13);
    await jobs();
    expect(await inbox(players[0], 'voting_reminder')).toEqual([]);
    await atHour(leagueId, '08:00');
    await jobs();
    expect(await inbox(players[0], 'voting_reminder')).toHaveLength(1);
  });

  it('ultime ore: sei ore prima, ma non nel sonno, e mai appena aperta', async () => {
    const at = async (from: string, to: string) =>
      (await sql(`select to_char(private.last_call($1::timestamp at time zone 'Europe/Rome', $2::timestamp at time zone 'Europe/Rome', 'Europe/Rome') at time zone 'Europe/Rome', 'DD HH24:MI') as t`, [from, to]))[0].t;
    expect(await at('2027-01-10 22:00', '2027-01-11 22:00')).toBe('11 16:00');
    expect(await at('2027-01-10 12:00', '2027-01-11 12:00')).toBe('11 08:00'); // sarebbero le 6: si aspetta il mattino
    expect(await at('2027-01-10 09:00', '2027-01-12 09:00')).toBe('11 20:00'); // al mattino sarebbe tardi: la sera prima
    expect(await at('2027-01-10 12:00', '2027-01-10 18:00')).toBe('10 16:00'); // finestra breve: l'ultimo terzo
    expect(await at('2027-01-10 22:00', '2027-01-11 04:00')).toBe('11 00:00'); // tutta di notte: non prima di un terzo, quindi nessun sollecito
  });

  it('riaprendo avvisa chi non aveva votato, spostando la scadenza no', async () => {
    const { admin, players, id } = await opened();
    await ok(ballot(players[1], id, players, () => 7) as any);
    await ok(admin.api.rpc('reopen_voting', { p_match: id, p_hours: 6 }));
    await ok(admin.api.rpc('close_voting', { p_match: id }));
    await ok(admin.api.rpc('reopen_voting', { p_match: id, p_hours: 24 }));
    expect((await inbox(players[2], 'voting_open')).map((n) => n.title)).toEqual(['Pagelle da fare', 'Votazione riaperta']);
    expect(await inbox(players[1], 'voting_open')).toHaveLength(1);
  });

  it('ogni push va alla funzione con la parola d\'ordine, e porta il numero di pagelle da fare', async () => {
    const { players: [, b], id, players } = await opened();
    await ok(b.api.rpc('register_push_token', { p_token: `telefono-${b.userId}`, p_platform: 'ios' }));
    const badge = async () => {
      // spedizione vera in una transazione poi annullata: non parte niente
      const c = await db.connect();
      try {
        await c.query('begin');
        await c.query(`update public.notifications set push_state = 'skipped' where push_state = 'pending'`);
        await c.query(`insert into public.notifications (user_id, kind, title, body, push_state) values ($1, 'match_created', 't', 'b', 'pending')`, [b.userId]);
        await c.query('delete from private.push_config');
        await c.query(`insert into private.push_config (url, secret) values ('http://localhost:9/push', 'segreta')`);
        await c.query('select private.dispatch_push()');
        const { rows } = await c.query(`select url, headers, convert_from(body, 'utf8')::jsonb as body from net.http_request_queue order by id desc limit 1`);
        expect(rows[0]).toMatchObject({ url: 'http://localhost:9/push', headers: { 'x-push-secret': 'segreta' } });
        const m = rows[0].body.find((x: any) => x.token === `telefono-${b.userId}`);
        expect(m).toMatchObject({ platform: 'ios', title: 't', body: 'b', data: { kind: 'match_created' } });
        return m.badge;
      } finally {
        await c.query('rollback');
        c.release();
      }
    };
    expect(await badge()).toBe(1);
    await ok(ballot(b, id, players, () => 6) as any);
    expect(await badge()).toBe(0);
    // finche' nessuno ha configurato le chiavi non parte niente
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query('delete from private.push_config');
      const queued = async () => (await c.query('select count(*)::int as n from net.http_request_queue')).rows[0].n;
      const before = await queued();
      await c.query(`insert into public.notifications (user_id, kind, title, body, push_state) values ($1, 'match_created', 't', 'b', 'pending')`, [b.userId]);
      await c.query('select private.dispatch_push()');
      expect(await queued()).toBe(before);
    } finally {
      await c.query('rollback');
      c.release();
    }
  });
});

describe('eliminare un ospite', () => {
  const guestOf = (by: Player, league: string, name = 'Prova') => ok<string>(by.api.rpc('save_guest', { p_league: league, p_member: null, p_name: name, p_role: 'ATT' }));
  const seen = async (p: Player, id: string) => (await ok<any[]>(p.api.from('members_view').select('name, has_played').eq('id', id)))[0];

  it('se non ha mai giocato sparisce del tutto, libera il posto e resta solo nel registro', async () => {
    const { admin, players: [, b, c], leagueId } = await makeLeague(3);
    await ok(admin.api.rpc('set_member_role', { p_member: b.memberId, p_role: 'organizer' }));
    const guest = await guestOf(b, leagueId);
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(30), p_max_players: 4 });
    await ok(admin.api.rpc('respond_to_match', { p_match: id, p_response: 'going', p_member: guest }));
    expect(await seen(c, guest)).toEqual({ name: 'Prova', has_played: false });

    expect(await refused(c.api.rpc('delete_guest', { p_member: guest }))).toBe('not_allowed');
    expect(await refused(admin.api.rpc('delete_guest', { p_member: c.memberId }))).toBe('not_guest');
    await ok(admin.api.rpc('set_member_active', { p_member: guest, p_active: false }));
    await ok(b.api.rpc('delete_guest', { p_member: guest })); // chi puo' crearlo puo' anche disfarlo
    expect(await seen(admin, guest)).toBeUndefined();
    expect(await sql('select 1 from public.match_participants where member_id = $1', [guest])).toEqual([]);
    const log = await ok<any[]>(c.api.from('audit_log').select('action, details').in('action', ['guest_deleted', 'member_removed']));
    expect(log.map((e) => [e.action, e.details.name]).sort()).toEqual([['guest_deleted', 'Prova'], ['member_removed', 'Prova']]);
  });

  it('chi ha giocato resta, anche se la partita e\' stata annullata; tolto dalla formazione si puo\' eliminare', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const guest = await guestOf(admin, leagueId);
    const asGuest = { ...players[2], memberId: guest };
    const id = await makeMatch(admin, leagueId);
    await ok(saveResult(admin, id, [players[0], asGuest], [players[1]], [1, 0]) as any);
    expect((await seen(admin, guest)).has_played).toBe(true);
    expect(await refused(admin.api.rpc('delete_guest', { p_member: guest }))).toBe('has_played');
    await ok(admin.api.rpc('cancel_match', { p_match: id, p_reason: '' }));
    expect(await refused(admin.api.rpc('delete_guest', { p_member: guest }))).toBe('has_played'); // si puo' ancora ripristinare
    await ok(admin.api.rpc('restore_match', { p_match: id }));
    await ok(ballot(players[1], id, [players[0], players[1], asGuest], () => 7) as any);
    // era un errore: al suo posto c'era un iscritto
    await ok(saveResult(admin, id, [players[0], players[2]], [players[1]], [1, 0]) as any);
    await ok(admin.api.rpc('delete_guest', { p_member: guest }));
    expect((await ok<any[]>(admin.api.from('roster_view').select('member_id').eq('match_id', id))).map((r) => r.member_id).sort()).toEqual(players.map((p) => p.memberId).sort());
  });
});
