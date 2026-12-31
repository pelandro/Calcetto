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
  votes: (id: string, match: string) => ['league', id, 'votes', match] as const,
  stats: (id: string, season: string | null) => ['league', id, 'stats', season ?? 'career'] as const,
  history: (id: string, member: string) => ['league', id, 'history', member] as const,
  awards: (id: string, season: string) => ['league', id, 'awards', season] as const,
  partnerships: (id: string, season: string | null) => ['league', id, 'partnerships', season ?? 'career'] as const,
  records: (id: string) => ['league', id, 'records'] as const,
  teamRecord: (id: string, season: string | null) => ['league', id, 'team-record', season ?? 'career'] as const,
  debts: (id: string) => ['league', id, 'debts'] as const,
  games: (id: string) => ['league', id, 'games'] as const,
  reliability: (id: string, member: string) => ['league', id, 'reliability', member] as const,
  audit: (id: string) => ['league', id, 'audit'] as const,
};

/**
 * Cosa rileggere dopo un segnale. I casi frequenti (una risposta, una scheda, una quota) toccano poche cose;
 * tutto il resto, e qualunque segnale non riconosciuto, ricarica la lega intera.
 */
export function keysFor(league: string, scope?: string, match?: string | null): readonly (readonly string[])[] {
  if (scope === 'members') return [keys.members(league), keys.leagues, keys.audit(league)];
  if (match && scope === 'roster') return [keys.upcomingRosters(league), keys.match(league, match)];
  if (match && scope === 'ballot') return [keys.match(league, match), keys.openBallots];
  if (match && scope === 'paid') return [keys.match(league, match), keys.debts(league)];
  return [keys.league(league), keys.leagues, keys.openBallots];
}
