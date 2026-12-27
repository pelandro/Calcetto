/** Tutto cio' che riguarda una lega inizia con ['league', id]: un segnale realtime la ricarica intera. */
export const keys = {
  profile: ['profile'] as const,
  leagues: ['leagues'] as const,
  prefs: ['prefs'] as const,
  inbox: ['inbox'] as const,
  openBallots: ['open-ballots'] as const,
  avatars: (paths: string[]) => ['avatars', ...paths] as const,
  league: (id: string) => ['league', id] as const,
  members: (id: string) => ['league', id, 'members'] as const,
  seasons: (id: string) => ['league', id, 'seasons'] as const,
  matches: (id: string) => ['league', id, 'matches'] as const,
  upcomingRosters: (id: string) => ['league', id, 'upcoming-rosters'] as const,
  match: (id: string, match: string) => ['league', id, 'match', match] as const,
  stats: (id: string, season: string | null) => ['league', id, 'stats', season ?? 'career'] as const,
  history: (id: string, member: string) => ['league', id, 'history', member] as const,
  awards: (id: string, season: string) => ['league', id, 'awards', season] as const,
  audit: (id: string) => ['league', id, 'audit'] as const,
};
