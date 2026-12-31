import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Debt } from '@/domain/messages';
import type { Game } from '@/domain/story';
import type {
  AppNotification, AuditEntry, Award, DateVote, Goal, HistoryEntry, League, Match, Member, Partnership, Profile, Rating, RosterEntry, Season, Stats, TeamBest, TeamRecord, Vote, VotingStatus,
} from '@/domain/types';
import { unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { keys } from './keys';

export interface LeagueEntry extends League {
  me: { id: string; role: Member['role'] };
}

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: keys.profile,
    queryFn: async () => (await unwrap(supabase.from('profiles').select('*').eq('id', userId).single())) as Profile,
  });

export const leaguesQuery = (userId: string) =>
  queryOptions({
    queryKey: keys.leagues,
    // sempre riletta: l'elenco salvato sul telefono puo' essere di un attimo prima di creare o cambiare lega,
    // e fidandosene si resterebbe fuori da una lega che esiste
    staleTime: 0,
    queryFn: async () => {
      const rows = await unwrap(
        supabase.from('league_members').select('id, role, joined_at, leagues(*)').eq('user_id', userId).eq('status', 'active').order('joined_at'),
      );
      return rows.map((r) => ({ ...(r.leagues as unknown as League), me: { id: r.id, role: r.role } })) as LeagueEntry[];
    },
  });

export const membersQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.members(leagueId),
    queryFn: async () => (await unwrap(supabase.from('members_view').select('*').eq('league_id', leagueId).order('name'))) as unknown as Member[],
  });

export const seasonsQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.seasons(leagueId),
    queryFn: async () => (await unwrap(supabase.from('seasons').select('*').eq('league_id', leagueId).order('started_at', { ascending: false }))) as Season[],
  });

/** Solo le colonne che l'app usa: l'elenco delle partite e' la lettura piu' pesante e si ripete a ogni aggiornamento. */
const MATCH = 'id, league_id, season_id, series_id, starts_at, duration_min, venue, address, max_players, notes, fee_cents, status, cancel_reason, team_a_name, team_b_name, score_a, score_b, voting_opened_at, voting_closes_at, voting_closed_at, vote_visibility, formation, version, called_at, internal, formation_b, date_options' as const;

export const matchesQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.matches(leagueId),
    queryFn: async () => (await unwrap(supabase.from('matches').select(MATCH).eq('league_id', leagueId).order('starts_at', { ascending: false }).limit(500))) satisfies Match[],
  });

/** Presenze di tutte le partite da giocare, per Home e calendario. */
export const upcomingRostersQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.upcomingRosters(leagueId),
    queryFn: async () => {
      const open = await unwrap(supabase.from('matches').select('id').eq('league_id', leagueId).eq('status', 'scheduled'));
      if (!open.length) return [];
      return (await unwrap(supabase.from('roster_view').select('*').in('match_id', open.map((m) => m.id)))) as unknown as RosterEntry[];
    },
  });

export interface MatchDetail {
  match: Match;
  roster: RosterEntry[];
  goals: Goal[];
  ratings: Rating[];
  voting: VotingStatus[];
  /** Solo mentre c'e' un sondaggio sulla data. Manca nei dati salvati da una versione precedente. */
  dates?: DateVote[];
}

export const matchQuery = (leagueId: string, matchId: string) =>
  queryOptions({
    queryKey: keys.match(leagueId, matchId),
    queryFn: async (): Promise<MatchDetail> => {
      const [match, roster, goals, ratings, voting, dates] = await Promise.all([
        unwrap(supabase.from('matches').select(MATCH).eq('id', matchId).single()),
        unwrap(supabase.from('roster_view').select('*').eq('match_id', matchId)),
        unwrap(supabase.from('goals').select('*').eq('match_id', matchId).order('seq')),
        unwrap(supabase.from('match_ratings').select('*').eq('match_id', matchId).order('rank')),
        unwrap(supabase.rpc('get_voting_status', { p_match: matchId })),
        unwrap(supabase.from('date_votes').select('match_id, member_id, picks').eq('match_id', matchId)),
      ]);
      return { match, roster, goals, ratings, voting, dates } as unknown as MatchDetail;
    },
  });

/** Chi ha dato quale voto. Il database risponde solo a chi puo' saperlo; sul telefono non si salva. */
export const votesQuery = (leagueId: string, matchId: string) =>
  queryOptions({
    queryKey: keys.votes(leagueId, matchId),
    queryFn: async () => (await unwrap(supabase.rpc('get_match_votes', { p_match: matchId }))) satisfies Vote[],
  });

export const statsQuery = (leagueId: string, seasonId: string | null) =>
  queryOptions({
    queryKey: keys.stats(leagueId, seasonId),
    queryFn: async () => (await unwrap(supabase.rpc('get_league_stats', { p_league: leagueId, p_season: seasonId ?? undefined }))) as unknown as Stats[],
  });

export const historyQuery = (leagueId: string, memberId: string) =>
  queryOptions({
    queryKey: keys.history(leagueId, memberId),
    queryFn: async () => (await unwrap(supabase.rpc('get_member_history', { p_member: memberId }))) as unknown as HistoryEntry[],
  });

export const awardsQuery = (leagueId: string, seasonId: string) =>
  queryOptions({
    queryKey: keys.awards(leagueId, seasonId),
    queryFn: async () => (await unwrap(supabase.rpc('get_season_awards', { p_season: seasonId }))) as unknown as Award[],
  });

/** season: null = da sempre. */
export const partnershipsQuery = (leagueId: string, season: string | null) =>
  queryOptions({
    queryKey: keys.partnerships(leagueId, season),
    queryFn: async () => (await unwrap(supabase.rpc('get_partnerships', { p_league: leagueId, p_season: season ?? undefined }))) satisfies Partnership[],
  });

export const recordsQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.records(leagueId),
    queryFn: async () => (await unwrap(supabase.rpc('get_records', { p_league: leagueId }))) as TeamBest[],
  });

export const teamRecordQuery = (leagueId: string, season: string | null) =>
  queryOptions({
    queryKey: keys.teamRecord(leagueId, season),
    queryFn: async () => (await unwrap(supabase.rpc('get_team_record', { p_league: leagueId, p_season: season ?? undefined })))[0] satisfies TeamRecord,
  });

/** Tutte le partite giocate, con squadre e gol: per il racconto della partita e le rivalita'. */
export const gamesQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.games(leagueId),
    queryFn: async () => (await unwrap(supabase.rpc('get_league_games', { p_league: leagueId }))) as unknown as Game[],
  });

/** Conferme, assenze e ritiri all'ultimo: il database risponde solo a chi organizza. */
export const reliabilityQuery = (leagueId: string, memberId: string) =>
  queryOptions({
    queryKey: keys.reliability(leagueId, memberId),
    queryFn: async () => (await unwrap(supabase.rpc('get_reliability', { p_member: memberId })))[0],
  });

export const debtsQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.debts(leagueId),
    queryFn: async () => (await unwrap(supabase.rpc('get_debts', { p_league: leagueId }))) as Debt[],
  });

export const auditQuery = (leagueId: string) =>
  queryOptions({
    queryKey: keys.audit(leagueId),
    queryFn: async () =>
      (await unwrap(supabase.from('audit_log').select('*').eq('league_id', leagueId).order('id', { ascending: false }).limit(100))) as unknown as AuditEntry[],
  });

export const inboxQuery = queryOptions({
  queryKey: keys.inbox,
  queryFn: async () => (await unwrap(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60))) as AppNotification[],
});

export const openBallotsQuery = queryOptions({
  queryKey: keys.openBallots,
  queryFn: () => unwrap(supabase.rpc('my_open_ballots')),
});

export const prefsQuery = queryOptions({
  queryKey: keys.prefs,
  queryFn: () => unwrap(supabase.from('notification_prefs').select('*').single()),
});

/** Premi delle stagioni archiviate, per bacheche e carte. */
export function useArchivedAwards(leagueId: string, seasons: Season[] | undefined) {
  const archived = useMemo(() => (seasons ?? []).filter((s) => s.status === 'archived'), [seasons]);
  return useQueries({
    queries: archived.map((s) => awardsQuery(leagueId, s.id)),
    combine: (res) => archived.map((season, i) => ({ season, awards: res[i].data ?? [] })),
  });
}

const WEEK = 7 * 86_400;

/** Le foto sono private: servono link firmati, richiesti tutti insieme e validi una settimana. */
export function useAvatarUrls(paths: (string | null | undefined)[]) {
  const list = useMemo(() => [...new Set(paths.filter((p): p is string => !!p))].sort(), [paths]);
  return useQuery({
    queryKey: keys.avatars(list),
    enabled: list.length > 0,
    staleTime: (WEEK - 86_400) * 1000,
    placeholderData: (prev: Record<string, string> | undefined) => prev,
    queryFn: async (): Promise<Record<string, string>> => {
      const urls = await unwrap(supabase.storage.from('avatars').createSignedUrls(list, WEEK));
      return Object.fromEntries(urls.filter((u) => u.path && u.signedUrl).map((u) => [u.path!, u.signedUrl!]));
    },
  }).data;
}
