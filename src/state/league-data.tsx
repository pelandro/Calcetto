import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { CardPlayer } from '@/components/card/PlayerCard';
import { matchesQuery, matchQuery, membersQuery, seasonsQuery, statsQuery, useArchivedAwards, useAvatarUrls } from '@/data/queries';
import { activeCard, awardsOf, milestoneJustReached, worstOf, type ActiveCard } from '@/domain/cards';
import type { SkillsOf } from '@/domain/lineup';
import { ageOn } from '@/domain/person';
import { rank, RANKINGS } from '@/domain/rankings';
import type { Award, Match, Member, Season, Stats } from '@/domain/types';
import type { Loadable } from '@/ui/feedback';
import { useSession } from './session';

interface LeagueData {
  loading: boolean;
  /** Le letture senza cui le schermate non possono disegnarsi. */
  essential: Loadable[];
  members: Member[];
  /** Solo chi e' ancora nella lega. */
  active: Member[];
  member: (id: string | null | undefined) => Member | undefined;
  name: (id: string | null | undefined) => string;
  avatarUrl: (m: Member | undefined) => string | undefined;
  seasons: Season[];
  season: Season | undefined;
  matches: Match[];
  career: Map<string, Stats>;
  current: Map<string, Stats>;
  /** Vero per chi porta l'Overall dalle stagioni passate e in questa non ha ancora una pagella. */
  startsSeason: (id: string) => boolean;
  archive: { season: Season; awards: Award[] }[];
  cardOf: (id: string) => ActiveCard;
  playerOf: (m: Member) => CardPlayer;
  /** Ruoli di un giocatore, per metterlo in campo da solo. */
  skills: SkillsOf;
}

const Ctx = createContext<LeagueData | null>(null);
const byMember = (list: Stats[] | undefined) => new Map((list ?? []).map((s) => [s.member_id, s]));
const averageRanking = RANKINGS.find((r) => r.key === 'avg')!;

/** Dati della lega attiva, letti una volta e condivisi da tutte le schermate. */
export function LeagueDataProvider({ children }: { children: ReactNode }) {
  // finche' non c'e' una lega resta vuoto, senza smontare la navigazione sottostante
  const { league } = useSession();
  const id = league?.id ?? '';
  const enabled = !!league;
  const members = useQuery({ ...membersQuery(id), enabled });
  const seasons = useQuery({ ...seasonsQuery(id), enabled });
  const matches = useQuery({ ...matchesQuery(id), enabled });
  const season = seasons.data?.find((s) => s.status === 'active');
  const career = useQuery({ ...statsQuery(id, null), enabled });
  const current = useQuery({ ...statsQuery(id, season?.id ?? null), enabled: !!season });
  const archive = useArchivedAwards(id, seasons.data);

  // l'ultima partita votata decide MVP e traguardi; l'ultima giocata puo' essere ancora in votazione
  const lastClosed = matches.data?.find((m) => m.status === 'closed');
  const last = useQuery({ ...matchQuery(id, lastClosed?.id ?? ''), enabled: !!lastClosed }).data;

  const minMatches = league?.ranking_min_matches ?? 5;
  const paths = useMemo(() => (members.data ?? []).map((m) => m.avatar_path), [members.data]);
  const urls = useAvatarUrls(paths);

  const value = useMemo<LeagueData>(() => {
    const all = members.data ?? [];
    const index = new Map(all.map((m) => [m.id, m]));
    const careerMap = byMember(career.data);
    const currentMap = byMember(current.data);
    const leaders = new Set(
      rank(current.data ?? [], averageRanking, minMatches).filter((r) => r.position === 1).map((r) => r.stats.member_id),
    );
    const mvps = new Set((last?.ratings ?? []).filter((r) => r.is_mvp).map((r) => r.member_id));
    const worst = league?.porcobaleno === false ? new Set<string>() : worstOf(last?.ratings ?? []);
    const lastPlayed = new Set((last?.roster ?? []).filter((r) => r.played).map((r) => r.member_id));
    const lastAwards = archive[0]?.awards ?? [];

    const cardOf = (memberId: string) => {
      const s = careerMap.get(memberId);
      const milestone =
        s && last && lastPlayed.has(memberId)
          ? milestoneJustReached(s, {
              played: 1,
              goals: last.goals.filter((g) => g.scorer_id === memberId && !g.own_goal).length,
              assists: last.goals.filter((g) => g.assist_id === memberId).length + (last.roster.find((r) => r.member_id === memberId)?.extra_assists ?? 0),
              mvps: mvps.has(memberId) ? 1 : 0,
            })
          : null;
      return activeCard({
        career: s,
        seasonRated: currentMap.get(memberId)?.rated ?? 0,
        isLastMvp: mvps.has(memberId),
        isLastWorst: worst.has(memberId),
        isLeader: leaders.has(memberId),
        milestone,
        lastSeasonAwards: awardsOf(lastAwards, memberId),
      });
    };
    const avatarUrl = (m: Member | undefined) => (m?.avatar_path ? urls?.[m.avatar_path] : undefined);

    return {
      loading: !members.data || !seasons.data || !matches.data || !career.data,
      essential: [members, seasons, matches, career],
      members: all,
      active: all.filter((m) => m.status === 'active'),
      member: (x) => (x ? index.get(x) : undefined),
      name: (x) => (x ? (index.get(x)?.name ?? 'Giocatore') : ''),
      avatarUrl,
      seasons: seasons.data ?? [],
      season,
      matches: matches.data ?? [],
      career: careerMap,
      current: currentMap,
      startsSeason: (x) => !!current.data && (seasons.data?.length ?? 0) > 1 && !!careerMap.get(x)?.rated && !currentMap.get(x)?.rated,
      archive,
      cardOf,
      playerOf: (m) => ({ name: m.name, role: m.primary_role, tag: m.tag, age: ageOn(m.birth_date), foot: m.foot, avatarUrl: avatarUrl(m), style: m.card_style, number: m.shirt_number }),
      skills: (x) => ({ role: index.get(x)?.primary_role ?? 'JOL', second: index.get(x)?.secondary_role }),
    };
    // le query restituiscono riferimenti stabili finche' i dati non cambiano
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members.data, seasons.data, matches.data, career.data, current.data, last, archive, urls, minMatches, league?.porcobaleno, members.isError, seasons.isError, matches.isError, career.isError, members.isPaused, seasons.isPaused, matches.isPaused, career.isPaused]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLeagueData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('LeagueDataProvider mancante');
  return v;
}
