import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Match, RosterEntry } from '@/domain/types';
import { useCurrentLeague } from '@/state/session';
import { matchQuery, upcomingRostersQuery, type MatchDetail } from './queries';

export interface Attendance {
  /** Confermati che hanno un posto, in ordine di risposta. */
  squad: RosterEntry[];
  waiting: RosterEntry[];
  maybe: RosterEntry[];
  out: RosterEntry[];
  mine: RosterEntry | undefined;
}

export function attendance(roster: RosterEntry[], me: string): Attendance {
  const bySlot = (a: RosterEntry, b: RosterEntry) => (a.slot ?? 999) - (b.slot ?? 999);
  return {
    squad: roster.filter((r) => r.in_squad).sort(bySlot),
    waiting: roster.filter((r) => r.waitlisted).sort(bySlot),
    maybe: roster.filter((r) => r.response === 'maybe'),
    out: roster.filter((r) => r.response === 'out'),
    mine: roster.find((r) => r.member_id === me),
  };
}

/** Presenze delle partite in programma, indicizzate per partita. */
export function useUpcomingAttendance() {
  const { league, me } = useCurrentLeague();
  const { data } = useQuery(upcomingRostersQuery(league.id));
  return useMemo(() => {
    const groups = new Map<string, RosterEntry[]>();
    for (const r of data ?? []) groups.set(r.match_id, [...(groups.get(r.match_id) ?? []), r]);
    return (matchId: string) => attendance(groups.get(matchId) ?? [], me.id);
  }, [data, me.id]);
}

export function useMatch(id: string | undefined) {
  const { league } = useCurrentLeague();
  return useQuery({ ...matchQuery(league.id, id ?? ''), enabled: !!id });
}

export const isOver = (m: Pick<Match, 'starts_at' | 'duration_min'>, now = Date.now()) => new Date(m.starts_at).getTime() + m.duration_min * 60_000 < now;
export const hasStarted = (m: Pick<Match, 'starts_at'>, now = Date.now()) => new Date(m.starts_at).getTime() <= now;

/** A chi tocca la quota: prima della partita ai confermati, dopo a chi ha giocato davvero. */
export const payersOf = (d: MatchDetail) => d.roster.filter((r) => (d.match.status === 'scheduled' ? r.in_squad : r.played));
