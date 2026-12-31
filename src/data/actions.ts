import { useMutation, useQueryClient, type QueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import type { DraftGoal } from '@/domain/result';
import { oursOf, spotsOf, type Lineup } from '@/domain/lineup';
import type { CardStyle, Foot, Match, MemberRole, Role, RosterEntry, Rsvp, Side, VoteVisibility } from '@/domain/types';
import { type AppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { keys, keysFor } from './keys';
import type { MatchDetail } from './queries';

export const newId = () => randomUUID();
const rpc = supabase.rpc.bind(supabase);

export interface MatchForm {
  starts_at: string;
  duration: number;
  venue: string;
  address: string;
  max_players: number;
  notes: string;
  fee_cents: number | null;
  /** Vuoto = "Avversari". */
  opponent: string;
  /** Si gioca fra di noi. */
  internal: boolean;
  /** Date da mettere ai voti, solo per una partita nuova. */
  date_options?: string[] | null;
}
const matchArgs = (f: MatchForm) => ({
  p_starts_at: f.starts_at, p_duration: f.duration, p_venue: f.venue, p_address: f.address, p_max_players: f.max_players, p_notes: f.notes, p_fee_cents: f.fee_cents ?? undefined, p_opponent: f.opponent, p_internal: f.internal,
});

/** Operazioni remote. Le regole stanno nel database: qui si passano solo i dati. */
export const api = {
  createLeague: (name: string, season: string) => unwrap(rpc('create_league', { p_name: name, p_season_name: season })),
  previewInvite: async (code: string) => (await unwrap(rpc('preview_invite', { p_code: code })))[0],
  joinLeague: (code: string) => unwrap(rpc('join_league', { p_code: code })),
  leaveLeague: (id: string) => unwrap(rpc('leave_league', { p_league: id })),
  deleteLeague: (id: string, name: string) => unwrap(rpc('delete_league', { p_league: id, p_confirm_name: name })),
  updateLeague: (id: string, patch: { name?: string; ranking_min_matches?: number; voting_hours?: number; voting_min_hours?: number; vote_visibility?: VoteVisibility; pay_link?: string | null; app_link?: string | null; porcobaleno?: boolean; reveal_hour?: number | null }) =>
    unwrap(supabase.from('leagues').update(patch).eq('id', id)),
  regenerateCode: (id: string) => unwrap(rpc('regenerate_invite_code', { p_league: id })),
  setMemberRole: (id: string, role: MemberRole) => unwrap(rpc('set_member_role', { p_member: id, p_role: role })),
  setMemberActive: (id: string, active: boolean) => unwrap(rpc('set_member_active', { p_member: id, p_active: active })),
  setShirtNumber: (member: string, n: number | null) => unwrap(rpc('set_shirt_number', { p_member: member, p_number: n as number })),
  saveGuest: (league: string, member: string | null, name: string, role: Role) =>
    unwrap(rpc('save_guest', { p_league: league, p_member: member as string, p_name: name, p_role: role })),
  deleteGuest: (id: string) => unwrap(rpc('delete_guest', { p_member: id })),
  mergeGuest: (guest: string, member: string) => unwrap(rpc('merge_guest', { p_guest: guest, p_member: member })),
  guestClaim: (id: string) => unwrap(rpc('create_guest_claim', { p_member: id })),
  closeSeason: (id: string, next: string) => unwrap(rpc('close_season', { p_season: id, p_new_name: next })),
  renameSeason: (id: string, name: string) => unwrap(rpc('rename_season', { p_season: id, p_name: name })),

  createMatch: (id: string, league: string, f: MatchForm, repeatWeeks: number | null) =>
    unwrap(rpc('create_match', { p_id: id, p_league: league, ...matchArgs(f), p_repeat_weeks: repeatWeeks ?? undefined, p_date_options: f.date_options ?? undefined })),
  updateMatch: (id: string, version: number, f: MatchForm, wholeSeries: boolean) =>
    unwrap(rpc('update_match', { p_match: id, p_version: version, ...matchArgs(f), p_whole_series: wholeSeries })),
  cancelMatch: (id: string, reason: string, stopSeries: boolean) =>
    unwrap(rpc('cancel_match', { p_match: id, p_reason: reason, p_stop_series: stopSeries })),
  callSubstitutes: (id: string) => unwrap(rpc('call_substitutes', { p_match: id })),
  restoreMatch: (id: string) => unwrap(rpc('restore_match', { p_match: id })),
  deleteMatch: (id: string, stopSeries: boolean) => unwrap(rpc('delete_match', { p_match: id, p_stop_series: stopSeries })),
  saveTeams: (m: Pick<Match, 'id' | 'version' | 'team_a_name' | 'team_b_name'>, l: Lineup, roles: Record<string, Role>, notify: boolean) =>
    unwrap(rpc('save_teams', {
      p_match: m.id, p_version: m.version, p_team_a: oursOf(l), p_team_b: l.others, p_name_a: m.team_a_name, p_name_b: m.team_b_name,
      p_roles: roles, p_notify: notify, p_formation: l.formation, p_spots: spotsOf(l), p_formation_b: l.rival?.formation,
    })),
  saveResult: (id: string, version: number, request: string, score: Record<Side, number>, formation: { a: string; b?: string }, lineup: { member_id: string; team: Side; role: Role; spot: number | null; extra_assists: number }[], goals: DraftGoal[]) =>
    unwrap(rpc('save_result', {
      p_match: id, p_version: version, p_request: request, p_score_a: score.A, p_score_b: score.B, p_formation: formation.a, p_formation_b: formation.b,
      p_lineup: lineup, p_goals: goals as unknown as Record<string, string>[],
    })),
  bringFriend: (match: string, name: string) => unwrap(rpc('bring_friend', { p_match: match, p_name: name })),
  removeFriend: (match: string, member: string) => unwrap(rpc('remove_friend', { p_match: match, p_member: member })),
  setDatePoll: (match: string, options: string[]) => unwrap(rpc('set_date_poll', { p_match: match, p_options: options })),
  voteDate: (match: string, picks: string[]) => unwrap(rpc('vote_date', { p_match: match, p_picks: picks })),
  chooseDate: (match: string, startsAt: string) => unwrap(rpc('choose_date', { p_match: match, p_starts_at: startsAt })),
  myBallot: (match: string) => unwrap(rpc('get_my_ballot', { p_match: match })),
  setFee: (id: string, cents: number | null) => unwrap(rpc('set_match_fee', { p_match: id, p_fee_cents: cents as number })),
  settle: (member: string) => unwrap(rpc('settle_debts', { p_member: member })),
  skipVote: (match: string, skip: boolean) => unwrap(rpc('skip_vote', { p_match: match, p_skip: skip })),
  closeVoting: (id: string) => unwrap(rpc('close_voting', { p_match: id })),
  reopenVoting: (id: string, hours: number) => unwrap(rpc('reopen_voting', { p_match: id, p_hours: hours })),
  voidBallot: (id: string, voter: string, reason: string) => unwrap(rpc('void_ballot', { p_match: id, p_voter: voter, p_reason: reason })),

  updateProfile: (id: string, patch: Partial<{ full_name: string; nickname: string | null; avatar_path: string | null; primary_role: Role; secondary_role: Role | null; bio: string | null; birth_date: string | null; tag: string | null; foot: Foot | null; card_style: CardStyle }>) =>
    unwrap(supabase.from('profiles').update(patch).eq('id', id)),
  updatePrefs: (id: string, patch: Partial<Record<'match_new' | 'match_changes' | 'reminders' | 'voting' | 'results', boolean>>) => unwrap(supabase.from('notification_prefs').update(patch).eq('user_id', id)),
  markAllRead: () => unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)),
  deleteAccount: () => unwrap(rpc('delete_my_account')),
};

/** Esegue un'operazione e ricarica cio' che puo' essere cambiato. */
export function useAction<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  opts: { leagueId?: string; onSuccess?: (r: R, args: A) => void; onError?: (e: AppError) => void } = {},
) {
  const qc = useQueryClient();
  const m = useMutation<R, AppError, A>({
    mutationFn: (args) => fn(...args),
    onSuccess: (r, args) => opts.onSuccess?.(r, args),
    onError: (e) => opts.onError?.(e),
    onSettled: () => refresh(qc, opts.leagueId),
  });
  return { run: (...args: A) => m.mutate(args), busy: m.isPending, error: m.error, reset: m.reset };
}

/** Rilegge tutto, tranne i link delle foto: valgono una settimana e rifarli obbliga a riscaricarle. */
export const refreshAll = (qc: QueryClient) => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'avatars' });

export function refresh(qc: QueryClient, leagueId?: string, scope?: string, matchId?: string) {
  const touched = leagueId ? keysFor(leagueId, scope, matchId) : [keys.leagues, keys.openBallots];
  for (const queryKey of touched) void qc.invalidateQueries({ queryKey });
}

// ---------------------------------------------------------------- operazioni che sopravvivono all'offline
// Entrambe sono idempotenti sul server: si possono ritentare anche dopo aver chiuso l'app.

/** onBehalf: risposta segnata da chi organizza per qualcun altro. */
export interface RsvpVars { leagueId: string; matchId: string; memberId: string; response: Rsvp; onBehalf?: boolean }
/** visibility: cio' che ha letto chi vota. Assente nelle schede rimaste in coda da una versione precedente, che restano segrete. */
export interface BallotVars { leagueId: string; matchId: string; requestId: string; votes: Record<string, number>; visibility?: VoteVisibility; replace?: boolean }

export const RSVP = ['rsvp'] as const;
export const BALLOT = ['ballot'] as const;

// Circa tre minuti di tentativi: tornata la rete, l'accesso può impiegarne più di uno a rinnovarsi.
const offlineRetry = { networkMode: 'offlineFirst', retry: (n: number, e: unknown) => n < 10 && (e as AppError).code === 'offline', retryDelay: (n: number) => Math.min(30_000, 1000 * 2 ** n) } as const;

export function registerOfflineMutations(qc: QueryClient) {
  qc.setMutationDefaults(RSVP, {
    ...offlineRetry,
    scope: { id: 'rsvp' },
    mutationFn: (v: RsvpVars) => unwrap(rpc('respond_to_match', { p_match: v.matchId, p_response: v.response, ...(v.onBehalf && { p_member: v.memberId }) })),
    onMutate: async (v: RsvpVars) => {
      await qc.cancelQueries({ queryKey: keys.league(v.leagueId) });
      const patch = (rows: RosterEntry[]) => optimisticRsvp(rows, v);
      qc.setQueryData<RosterEntry[]>(keys.upcomingRosters(v.leagueId), (d) => d && patch(d));
      qc.setQueryData<MatchDetail>(keys.match(v.leagueId, v.matchId), (d) => d && { ...d, roster: patch(d.roster) });
    },
    // con altre risposte in coda si rilegge solo alla fine, altrimenti quelle gia' mostrate tornerebbero indietro
    onSettled: (_d, _e, v: RsvpVars) => { if (qc.isMutating({ mutationKey: RSVP }) === 1) refresh(qc, v.leagueId); },
  } as UseMutationOptions<unknown, AppError, RsvpVars> as never);

  qc.setMutationDefaults(BALLOT, {
    ...offlineRetry,
    // una correzione messa in coda non deve partire prima della scheda che corregge
    scope: { id: 'ballot' },
    mutationFn: (v: BallotVars) =>
      unwrap(rpc('submit_ballot', {
        p_match: v.matchId, p_request: v.requestId,
        p_votes: Object.entries(v.votes).map(([member_id, score]) => ({ member_id, score })),
        p_visibility: v.visibility,
        ...(v.replace && { p_replace: true }),
      })),
    onSettled: (_d, _e, v: BallotVars) => refresh(qc, v.leagueId),
  } as UseMutationOptions<unknown, AppError, BallotVars> as never);
}

/** Segna chi ha pagato. La spunta compare subito: al campo se ne toccano dieci di fila. */
export function useSetPaid(leagueId: string, matchId: string, onError: (e: AppError) => void) {
  const qc = useQueryClient();
  const key = keys.match(leagueId, matchId);
  return useMutation<unknown, AppError, { ids: string[]; paid: boolean }>({
    mutationKey: ['paid'],
    scope: { id: 'paid' },
    mutationFn: ({ ids, paid }) => unwrap(rpc('set_paid', { p_match: matchId, p_members: ids, p_paid: paid })),
    onMutate: async ({ ids, paid }) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<MatchDetail>(key, (d) => d && { ...d, roster: d.roster.map((r) => (ids.includes(r.member_id) ? { ...r, paid_at: paid ? new Date().toISOString() : null } : r)) });
    },
    onError,
    onSettled: () => { if (qc.isMutating({ mutationKey: ['paid'] }) === 1) refresh(qc, leagueId, 'paid', matchId); },
  }).mutate;
}

/** Sposta subito la mia risposta; posti e lista d'attesa li conferma il server un attimo dopo. */
function optimisticRsvp(rows: RosterEntry[], v: RsvpVars): RosterEntry[] {
  const mine = rows.find((r) => r.match_id === v.matchId && r.member_id === v.memberId);
  const rest = rows.filter((r) => r !== mine);
  const going = v.response === 'going';
  const next: RosterEntry = {
    match_id: v.matchId, member_id: v.memberId, played_role: null, spot: null, played: false,
    ...mine, response: v.response, team: going ? (mine?.team ?? null) : null,
    slot: null, in_squad: going, waitlisted: false, paid_at: mine?.paid_at ?? null,
  };
  return [...rest, next];
}
