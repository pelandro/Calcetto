import { afterAll, describe, expect, it } from 'vitest';
import { db, inHours, makeLeague, makeMatch, newClient, ok, password, refused, signUp, sql } from './helpers';

afterAll(() => db.end());

describe('account e leghe', () => {
  it('registra, crea il profilo, accede da un altro telefono e rifiuta password errate', async () => {
    const p = await signUp('Nino', 'POR');
    const other = newClient();
    await ok(other.auth.signInWithPassword({ email: p.email, password }));
    const profile = await ok<any>(other.from('profiles').select().eq('id', p.userId).single());
    expect(profile).toMatchObject({ full_name: 'Nino', primary_role: 'POR' });
    expect(profile.onboarded_at).not.toBeNull();
    expect((await newClient().auth.signInWithPassword({ email: p.email, password: 'sbagliata' })).error).not.toBeNull();
  });

  it('recupera la password con il codice ricevuto via email', async () => {
    const p = await signUp('Rino');
    const api = newClient();
    await ok(api.auth.resetPasswordForEmail(p.email) as any);
    let code: string | undefined;
    for (let i = 0; i < 20 && !code; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const found = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${p.email}`)}`)).json();
      if (!found.messages?.length) continue;
      const mail = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${found.messages[0].ID}`)).json();
      code = /\b(\d{6})\b/.exec(mail.Text)?.[1];
      expect(mail.Subject).toBe('Il tuo codice Ognissanti FC');
    }
    await ok(api.auth.verifyOtp({ email: p.email, token: code!, type: 'recovery' }) as any);
    await ok(api.auth.updateUser({ password: 'nuova-password-9' }) as any);
    await ok(newClient().auth.signInWithPassword({ email: p.email, password: 'nuova-password-9' }) as any);
  });

  it('gestisce inviti, codici sbagliati, uscita e rientro, rimozione', async () => {
    const { admin, players, leagueId, inviteCode } = await makeLeague(3);
    const [, b, c] = players;
    const x = await signUp('Xeno');
    expect(await refused(x.api.rpc('join_league', { p_code: 'AAAA2222' }))).toBe('bad_code');
    // il codice si puo' scrivere come viene
    const messy = `${inviteCode.slice(0, 4).toLowerCase()}-${inviteCode.slice(4)} `;
    const [preview] = await ok<any[]>(x.api.rpc('preview_invite', { p_code: messy }));
    expect(preview).toMatchObject({ league_name: 'Lega Test', members: 3, already_member: false });
    await ok(x.api.rpc('join_league', { p_code: messy }));
    await ok(x.api.rpc('join_league', { p_code: messy })); // doppio tocco: nessun duplicato
    expect(await ok<any[]>(admin.api.from('league_members').select().eq('user_id', x.userId))).toHaveLength(1);

    await ok(b.api.rpc('leave_league', { p_league: leagueId }));
    expect(await ok<any[]>(b.api.from('leagues').select().eq('id', leagueId))).toHaveLength(0);
    await ok(b.api.rpc('join_league', { p_code: inviteCode }));
    expect(await ok<any[]>(b.api.from('leagues').select().eq('id', leagueId))).toHaveLength(1);

    await ok(admin.api.rpc('set_member_active', { p_member: c.memberId, p_active: false }));
    expect(await refused(c.api.rpc('join_league', { p_code: inviteCode }))).toBe('removed');
    await ok(admin.api.rpc('set_member_active', { p_member: c.memberId, p_active: true }));
    expect(await ok<any[]>(c.api.from('leagues').select().eq('id', leagueId))).toHaveLength(1);

    const fresh = await ok<string>(admin.api.rpc('regenerate_invite_code', { p_league: leagueId }));
    expect(fresh).not.toBe(inviteCode);
    expect(await refused(x.api.rpc('join_league', { p_code: inviteCode }))).toBe('bad_code');
  });

  it('non lascia mai una lega senza amministratore', async () => {
    const { admin, players, leagueId } = await makeLeague(2);
    expect(await refused(admin.api.rpc('leave_league', { p_league: leagueId }))).toBe('last_admin');
    expect(await refused(admin.api.rpc('set_member_role', { p_member: admin.memberId, p_role: 'member' }))).toBe('last_admin');
    await ok(admin.api.rpc('set_member_role', { p_member: players[1].memberId, p_role: 'admin' }));
    await ok(admin.api.rpc('leave_league', { p_league: leagueId }));
  });

  it('un utente in due leghe vede dati separati e un estraneo non vede niente', async () => {
    const one = await makeLeague(2);
    const two = await makeLeague(2);
    const both = one.players[1];
    await ok(both.api.rpc('join_league', { p_code: two.inviteCode }));
    expect((await ok<any[]>(both.api.from('leagues').select())).map((l) => l.id).sort()).toEqual([one.leagueId, two.leagueId].sort());

    const matchId = await makeMatch(one.admin, one.leagueId, { p_starts_at: inHours(5) });
    const out = two.admin.api;
    for (const t of ['leagues', 'league_members', 'members_view', 'seasons', 'matches', 'audit_log'])
      expect((await ok<any[]>(out.from(t).select())).filter((r) => (r.league_id ?? r.id) === one.leagueId), t).toEqual([]);
    expect(await ok<any[]>(out.from('profiles').select().eq('id', one.admin.userId))).toEqual([]);
    expect(await refused(out.rpc('get_league_stats', { p_league: one.leagueId }))).toBe('not_member');
    expect(await refused(out.rpc('respond_to_match', { p_match: matchId, p_response: 'going' }))).toBe('not_member');
    // anonimo: nessun accesso
    expect(await refused(newClient().from('leagues').select())).toBe('42501');
    expect(await refused(newClient().rpc('get_league_stats', { p_league: one.leagueId }))).toBe('42501');
    // l'unica eccezione: il controllo anti-pausa, che non legge niente
    expect(await ok(newClient().rpc('ping'))).toBe(true);
  });

  it('un membro semplice non puo\' amministrare ne\' scrivere direttamente nelle tabelle', async () => {
    const { players: [admin, m], leagueId, seasonId } = await makeLeague(2);
    const matchId = await makeMatch(admin, leagueId, { p_starts_at: inHours(5) });
    const v = 1;
    const calls = {
      create_match: { p_id: matchId.replace(/^./, 'f'), p_league: leagueId, p_starts_at: inHours(3), p_duration: 60, p_venue: 'x', p_address: null, p_max_players: 10, p_notes: null },
      cancel_match: { p_match: matchId, p_reason: null },
      save_teams: { p_match: matchId, p_version: v, p_team_a: [], p_team_b: [], p_name_a: 'a', p_name_b: 'b' },
      close_season: { p_season: seasonId, p_new_name: 'x' },
      set_member_role: { p_member: m.memberId, p_role: 'admin' },
      save_guest: { p_league: leagueId, p_member: null, p_name: 'x', p_role: 'CEN' },
      regenerate_invite_code: { p_league: leagueId },
      delete_league: { p_league: leagueId, p_confirm_name: 'Lega Test' },
      close_voting: { p_match: matchId },
      reopen_voting: { p_match: matchId, p_hours: 5 },
    };
    for (const [fn, args] of Object.entries(calls)) expect(await refused(m.api.rpc(fn, args)), fn).toBe('not_allowed');
    expect(await ok<any[]>(m.api.from('leagues').update({ name: 'Mia' }).eq('id', leagueId).select())).toEqual([]);
    expect(await refused(m.api.from('league_members').update({ role: 'admin' }).eq('id', m.memberId))).toBe('42501');
    expect(await refused(m.api.from('matches').update({ score_a: 9 }).eq('id', matchId))).toBe('42501');
    expect(await refused(m.api.from('match_participants').insert({ match_id: matchId, member_id: m.memberId, league_id: leagueId }))).toBe('42501');
    expect(await ok<any[]>(m.api.from('profiles').update({ bio: 'hack' }).eq('id', admin.userId).select())).toEqual([]);
    // nemmeno l'admin aggira i vincoli delle impostazioni
    expect(await refused(admin.api.from('leagues').update({ min_ballots: 1 }).eq('id', leagueId))).toBe('23514');
  });

  it('protegge le foto: le vedono solo i compagni, le scrive solo il proprietario', async () => {
    const { players: [a, b] } = await makeLeague(2);
    const stranger = await signUp('Zeno');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const path = `${a.userId}/foto.png`;
    await ok(a.api.storage.from('avatars').upload(path, png, { contentType: 'image/png' }) as any);
    await ok(a.api.from('profiles').update({ avatar_path: path }).eq('id', a.userId));
    expect((await b.api.storage.from('avatars').createSignedUrl(path, 60)).error).toBeNull();
    expect((await stranger.api.storage.from('avatars').createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await b.api.storage.from('avatars').upload(`${a.userId}/altra.png`, png, { contentType: 'image/png' })).error).not.toBeNull();
    expect((await a.api.storage.from('avatars').upload(`${a.userId}/x.svg`, '<svg/>', { contentType: 'image/svg+xml' })).error).not.toBeNull();
    expect(await refused(a.api.from('profiles').update({ avatar_path: `${b.userId}/x.png` }).eq('id', a.userId))).toBe('23514');
    await ok(a.api.storage.from('avatars').remove([path]) as any);

    // un account non puo' riempire lo spazio di tutti, e il tetto e' solo suo
    const upload = (p: typeof a, n: number) => p.api.storage.from('avatars').upload(`${p.userId}/${n}.png`, png, { contentType: 'image/png' });
    for (let i = 0; i < 10; i++) expect((await upload(a, i)).error).toBeNull();
    expect((await upload(a, 10)).error).not.toBeNull();
    expect((await upload(b, 0)).error).toBeNull();
    await ok(a.api.storage.from('avatars').remove(Array.from({ length: 10 }, (_, i) => `${a.userId}/${i}.png`)) as any);
    expect((await upload(a, 11)).error).toBeNull();
  });

  it('un ospite puo\' essere reclamato e porta con se\' lo storico', async () => {
    const { admin, leagueId } = await makeLeague(1);
    const guest = await ok<string>(admin.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Cugino', p_role: 'ATT' }));
    const code = await ok<string>(admin.api.rpc('create_guest_claim', { p_member: guest }));
    const x = await signUp('Vito');
    expect((await ok<any[]>(x.api.rpc('preview_invite', { p_code: code })))[0].guest_name).toBe('Cugino');
    await ok(x.api.rpc('join_league', { p_code: code }));
    const m = await ok<any>(x.api.from('members_view').select().eq('id', guest).single());
    expect(m).toMatchObject({ user_id: x.userId, name: 'Vito', is_guest: false });
    expect(await refused(admin.api.rpc('save_guest', { p_league: leagueId, p_member: guest, p_name: 'Altro', p_role: 'ATT' }))).toBe('not_guest');
  });

  it('cancella l\'account conservando lo storico e passando la lega a un altro', async () => {
    const { players: [a, b], leagueId } = await makeLeague(2);
    await ok(a.api.rpc('delete_my_account'));
    expect(await sql('select 1 from auth.users where id = $1', [a.userId])).toEqual([]);
    expect(await sql('select 1 from public.profiles where id = $1', [a.userId])).toEqual([]);
    const members = await ok<any[]>(b.api.from('members_view').select().eq('league_id', leagueId));
    expect(members.find((m) => m.id === a.memberId)).toMatchObject({ name: 'Ex giocatore', status: 'left', user_id: null });
    expect(members.find((m) => m.id === b.memberId).role).toBe('admin');
    await ok(b.api.rpc('delete_my_account')); // ultimo rimasto: la lega non ha piu' senso
    expect(await sql('select 1 from public.leagues where id = $1', [leagueId])).toEqual([]);
  });
});
