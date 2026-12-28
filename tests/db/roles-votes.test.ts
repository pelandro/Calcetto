import { afterAll, describe, expect, it } from 'vitest';
import { ballot, db, getMatch, inHours, makeLeague, makeMatch, ok, refused, saveResult, uuid, type Player } from './helpers';

afterAll(() => db.end());

const votesOf = (p: Player, id: string) => p.api.rpc('get_match_votes', { p_match: id });
const promised = (voter: Player, id: string, all: Player[], visibility: string | undefined, score = 7) =>
  voter.api.rpc('submit_ballot', {
    p_match: id, p_request: uuid(), p_visibility: visibility,
    p_votes: all.filter((p) => p !== voter).map((p) => ({ member_id: p.memberId, score })),
  });

describe('vice admin', () => {
  it('manda avanti la lega, ma ruoli, regole e voti restano a chi amministra', async () => {
    const { admin, players: [, vice, c, d], leagueId, seasonId } = await makeLeague(4);
    await ok(admin.api.rpc('set_member_role', { p_member: vice.memberId, p_role: 'vice' }));
    expect((await ok<any[]>(vice.api.from('notifications').select().eq('kind', 'role_changed')))[0]).toMatchObject({ title: 'Ora sei vice admin' });

    // ruoli, regole ed eliminazione: no
    for (const p_role of ['admin', 'vice', 'organizer']) expect(await refused(vice.api.rpc('set_member_role', { p_member: c.memberId, p_role }))).toBe('not_allowed');
    expect(await refused(vice.api.rpc('set_member_role', { p_member: vice.memberId, p_role: 'admin' }))).toBe('not_allowed');
    expect(await ok<any[]>(vice.api.from('leagues').update({ name: 'Mia', vote_visibility: 'everyone' }).eq('id', leagueId).select())).toEqual([]);
    expect(await refused(vice.api.rpc('delete_league', { p_league: leagueId, p_confirm_name: 'Lega Test' }))).toBe('not_allowed');

    // non manda via chi amministra ne' un altro vice; gli altri si'
    await ok(admin.api.rpc('set_member_role', { p_member: d.memberId, p_role: 'vice' }));
    for (const p of [admin, d]) expect(await refused(vice.api.rpc('set_member_active', { p_member: p.memberId, p_active: false }))).toBe('not_allowed');
    await ok(vice.api.rpc('set_member_active', { p_member: c.memberId, p_active: false }));
    expect(await refused(admin.api.rpc('set_member_role', { p_member: c.memberId, p_role: 'admin' }))).toBe('not_member');
    await ok(vice.api.rpc('set_member_active', { p_member: c.memberId, p_active: true }));

    // inviti, ospiti, partite, votazioni, stagioni
    await ok(vice.api.rpc('regenerate_invite_code', { p_league: leagueId }));
    const guest = await ok<string>(vice.api.rpc('save_guest', { p_league: leagueId, p_member: null, p_name: 'Zio', p_role: 'POR' }));
    await ok(vice.api.rpc('create_guest_claim', { p_member: guest }));
    await ok(vice.api.rpc('merge_guest', { p_guest: guest, p_member: c.memberId }));
    const id = await makeMatch(vice, leagueId);
    const all = [admin, vice, c, d];
    await ok(await saveResult(vice, id, [admin, vice], [c, d], [2, 1]) as any);
    await ok(ballot(c, id, all, () => 7));
    await ok(vice.api.rpc('void_ballot', { p_match: id, p_voter: c.memberId, p_reason: 'Prova' }));
    for (const p of all) await ok(ballot(p, id, all, () => 7));
    await ok(vice.api.rpc('reopen_voting', { p_match: id, p_hours: 24 }));
    await ok(vice.api.rpc('cancel_match', { p_match: id, p_reason: null }));
    await ok(vice.api.rpc('restore_match', { p_match: id }));
    await ok(vice.api.rpc('cancel_match', { p_match: id, p_reason: null }));
    await ok(vice.api.rpc('rename_season', { p_season: seasonId, p_name: 'Prima' }));
    await ok(vice.api.rpc('close_season', { p_season: seasonId, p_new_name: 'Seconda' }));

    // un vice non basta a tenere in piedi la lega, ma e' il primo in fila se chi amministra elimina l'account
    expect(await refused(admin.api.rpc('leave_league', { p_league: leagueId }))).toBe('last_admin');
    await ok(admin.api.rpc('set_member_role', { p_member: d.memberId, p_role: 'organizer' }));
    await ok(admin.api.rpc('delete_my_account'));
    expect((await ok<any>(vice.api.from('members_view').select().eq('id', vice.memberId).single())).role).toBe('admin');
  });

  it('riceve gli avvisi di chi organizza', async () => {
    const { admin, players: [, vice, c], leagueId } = await makeLeague(3);
    await ok(admin.api.rpc('set_member_role', { p_member: vice.memberId, p_role: 'vice' }));
    const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(20) });
    await ok(c.api.rpc('respond_to_match', { p_match: id, p_response: 'going' }));
    await ok(c.api.rpc('respond_to_match', { p_match: id, p_response: 'out' }));
    expect(await ok<any[]>(vice.api.from('notifications').select().eq('kind', 'player_dropped'))).toHaveLength(1);
  });
});

describe('chi legge i voti', () => {
  it('anonimi: li legge solo un admin, e solo a pagelle uscite', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [, vice, c, d] = players;
    await ok(admin.api.rpc('set_member_role', { p_member: vice.memberId, p_role: 'vice' }));
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, [admin, vice], [c, d], [1, 0]) as any);
    expect((await getMatch(admin, id)).vote_visibility).toBe('admins');
    for (const p of [vice, c, d]) await ok(promised(p, id, players, 'admins', 6));
    expect(await refused(votesOf(admin, id))).toBe('voting_open');
    await ok(promised(admin, id, players, 'admins', 8));

    const votes = await ok<any[]>(votesOf(admin, id));
    expect(votes).toHaveLength(12);
    expect(votes.filter((v) => v.voter_id === admin.memberId).map((v) => v.score)).toEqual([8, 8, 8]);
    for (const p of [vice, c]) expect(await refused(votesOf(p, id))).toBe('not_allowed');
    const stranger = (await makeLeague(1)).admin;
    expect(await refused(votesOf(stranger, id))).toBe('not_member');
    // la tabella resta chiusa: si passa solo dalla funzione
    expect(await refused(admin.api.from('votes').select())).toBe('42501');
    expect(await refused(admin.api.from('ballots').select('visibility'))).toBe('42501');

    // chi elimina l'account torna anonimo; la media resta quella
    const before = await ok<any[]>(c.api.from('match_ratings').select('member_id, rating').eq('match_id', id).order('member_id'));
    await ok(d.api.rpc('delete_my_account'));
    expect((await ok<any[]>(votesOf(admin, id))).some((v) => v.voter_id === d.memberId)).toBe(false);
    expect(await ok<any[]>(c.api.from('match_ratings').select('member_id, rating').eq('match_id', id).order('member_id'))).toEqual(before);

    // riaprendo, i voti tornano nascosti anche a chi amministra
    await ok(admin.api.rpc('reopen_voting', { p_match: id, p_hours: 24 }));
    expect(await refused(votesOf(admin, id))).toBe('voting_open');
  });

  it('palesi: li vede tutta la lega, dalle partite votate dopo la scelta', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const [, b, c] = players;
    const first = await makeMatch(admin, leagueId, { p_starts_at: inHours(-5) });
    await ok(await saveResult(admin, first, [admin, b], [c], [1, 0]) as any);
    await ok(admin.api.from('leagues').update({ vote_visibility: 'everyone' }).eq('id', leagueId));
    // chi votava gia' con la regola di prima non viene scoperto, nemmeno se l'app chiede di piu'
    for (const p of players) await ok(promised(p, first, players, 'everyone'));
    expect(await refused(votesOf(b, first))).toBe('not_allowed');
    expect(await ok<any[]>(votesOf(admin, first))).toHaveLength(6);

    const second = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, second, [admin, b], [c], [1, 0]) as any);
    for (const p of players) await ok(promised(p, second, players, 'everyone'));
    expect(await ok<any[]>(votesOf(b, second))).toHaveLength(6);
    // tornare anonimi non nasconde ne' scopre il passato
    await ok(admin.api.from('leagues').update({ vote_visibility: 'admins' }).eq('id', leagueId));
    expect(await ok<any[]>(votesOf(b, second))).toHaveLength(6);

    const log = await ok<any[]>(b.api.from('audit_log').select().eq('league_id', leagueId).eq('action', 'vote_visibility').order('id'));
    expect(log.map((x) => [x.actor_id, x.details.to])).toEqual([[admin.memberId, 'everyone'], [admin.memberId, 'admins']]);
    expect(await refused(admin.api.from('leagues').update({ vote_visibility: 'secret' }).eq('id', leagueId))).toBe('23514');
  });

  it('chi ha votato con la promessa del segreto resta segreto, anche se poi completa la scheda', async () => {
    const { admin, players, leagueId } = await makeLeague(4);
    const [, b, c, d] = players;
    await ok(admin.api.from('leagues').update({ vote_visibility: 'everyone' }).eq('id', leagueId));
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, [admin, b], [c], [1, 0]) as any);
    await ok(ballot(b, id, [admin, b, c], () => 6)); // app di prima: non dice niente
    await ok(await saveResult(admin, id, [admin, b], [c, d], [1, 0]) as any);
    await ok(b.api.rpc('submit_ballot', { p_match: id, p_request: uuid(), p_votes: [{ member_id: d.memberId, score: 5 }], p_visibility: 'everyone' }));
    for (const p of [admin, c, d]) await ok(promised(p, id, players, 'everyone'));
    const votes = await ok<any[]>(votesOf(c, id));
    expect(new Set(votes.map((v) => v.voter_id))).toEqual(new Set([admin.memberId, c.memberId, d.memberId]));
    expect(votes).toHaveLength(9);
  });

  it('una partita votata prima di questa regola resta segreta per tutti', async () => {
    const { admin, players, leagueId } = await makeLeague(3);
    const id = await makeMatch(admin, leagueId);
    await ok(await saveResult(admin, id, [admin, players[1]], [players[2]], [1, 0]) as any);
    await db.query("update public.matches set vote_visibility = 'secret' where id = $1", [id]);
    for (const p of players) await ok(promised(p, id, players, 'admins'));
    expect(await ok<any[]>(votesOf(admin, id))).toEqual([]);
  });
});
