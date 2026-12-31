export type Role = 'POR' | 'DIF' | 'CEN' | 'ATT' | 'JOL';
export type MemberRole = 'admin' | 'vice' | 'organizer' | 'member';
/** Chi vede chi ha dato quale voto: nessuno, solo chi amministra, tutta la lega. */
export type VoteVisibility = 'secret' | 'admins' | 'everyone';
/** Come si disegna la carta: la classica dell'app, o la maglia di Ognissanti. */
export type CardStyle = 'classic' | 'club';
export type Foot = 'right' | 'left' | 'both';
/** A siamo noi, B sono gli avversari. */
export type Side = 'A' | 'B';
export type Rsvp = 'going' | 'maybe' | 'out';
export type MatchStatus = 'scheduled' | 'voting' | 'closed' | 'cancelled';
export type AwardKind =
  | 'best_player' | 'top_scorer' | 'top_assist' | 'most_mvp' | 'most_present' | 'most_consistent' | 'best_keeper';

export interface Profile {
  id: string;
  full_name: string;
  nickname: string | null;
  avatar_path: string | null;
  primary_role: Role | null;
  secondary_role: Role | null;
  bio: string | null;
  birth_date: string | null;
  tag: string | null;
  foot: Foot | null;
  card_style: CardStyle;
  onboarded_at: string | null;
}

export interface League {
  id: string;
  name: string;
  invite_code: string;
  timezone: string;
  ranking_min_matches: number;
  voting_hours: number;
  voting_min_hours: number;
  min_ballots: number;
  vote_visibility: VoteVisibility;
  /** Dove si paga la quota (PayPal, Satispay...). Come le due sotto, manca nei dati salvati da una versione precedente. */
  pay_link?: string | null;
  /** Dove si scarica l'app: va negli inviti. */
  app_link?: string | null;
  /** La carta arcobaleno di chi ha preso il voto piu' basso. Accesa se non detto altrimenti. */
  porcobaleno?: boolean;
  /** A che ora escono le pagelle. Vuoto = appena hanno finito tutti. Manca nei dati salvati da una versione precedente. */
  reveal_hour?: number | null;
}

export interface Member {
  id: string;
  league_id: string;
  user_id: string | null;
  role: MemberRole;
  status: 'active' | 'left' | 'removed';
  joined_at: string;
  is_guest: boolean;
  name: string;
  full_name: string | null;
  avatar_path: string | null;
  primary_role: Role;
  secondary_role: Role | null;
  bio: string | null;
  birth_date: string | null;
  /** Sigla scelta da chi gioca, da due a quattro caratteri. */
  tag: string | null;
  foot: Foot | null;
  /** Mancano nei dati salvati da una versione vecchia dell'app. */
  has_played?: boolean;
  card_style?: CardStyle;
  shirt_number?: number | null;
}

export interface Season {
  id: string;
  league_id: string;
  name: string;
  status: 'active' | 'archived';
  started_at: string;
  ended_at: string | null;
}

export interface Match {
  id: string;
  league_id: string;
  season_id: string;
  series_id: string | null;
  starts_at: string;
  duration_min: number;
  venue: string;
  address: string | null;
  /** Posti in campo delle due squadre insieme: vedi perSide. */
  max_players: number;
  notes: string | null;
  /** Quota a testa in centesimi. */
  fee_cents: number | null;
  status: MatchStatus;
  cancel_reason: string | null;
  team_a_name: string;
  team_b_name: string;
  score_a: number | null;
  score_b: number | null;
  voting_opened_at: string | null;
  voting_closes_at: string | null;
  voting_closed_at: string | null;
  /** Fissata quando si apre la votazione. Si legge con visibilityOf. */
  vote_visibility: VoteVisibility;
  /** Il nostro modulo, per esempio 3-3-2. Vuoto finche' nessuno lo sceglie. */
  formation: string | null;
  /** Si gioca fra di noi: servono giocatori per tutte e due le squadre. Manca nei dati salvati da una versione precedente. */
  internal?: boolean;
  /** Il modulo della seconda squadra, solo quando si gioca fra di noi. */
  formation_b?: string | null;
  /** Date proposte: finche' ci sono la data e' da decidere, e starts_at e' la prima. */
  date_options?: string[] | null;
  /** Ultima chiamata a chi non ha ancora detto di si'. Manca nei dati salvati da una versione vecchia dell'app. */
  called_at?: string | null;
  version: number;
}

export interface RosterEntry {
  match_id: string;
  member_id: string;
  response: Rsvp | null;
  team: Side | null;
  played_role: Role | null;
  /** Posto in campo nella propria squadra, da 0 (la porta). Vuoto = in panchina. */
  spot: number | null;
  played: boolean;
  slot: number | null;
  in_squad: boolean;
  waitlisted: boolean;
  paid_at: string | null;
  /** Chi ha portato quest'amico. Vuoto per tutti gli altri. */
  brought_by?: string | null;
  /** Assist per gol senza marcatore. Manca nei dati salvati da una versione precedente. */
  extra_assists?: number;
}

/** Le date in cui uno puo', finche' il sondaggio e' aperto. */
export interface DateVote {
  match_id: string;
  member_id: string;
  picks: string[];
}

export interface Goal {
  match_id: string;
  seq: number;
  team: Side;
  scorer_id: string;
  assist_id: string | null;
  own_goal: boolean;
}

/** Gli XP di una partita, voce per voce: la somma e' sempre `total`. */
export type Xp = Record<'vote' | 'played' | 'goals' | 'assists' | 'defense' | 'mvp' | 'debut' | 'limit' | 'total', number>;

export interface Rating {
  match_id: string;
  member_id: string;
  rating: number | null;
  votes_count: number;
  rank: number | null;
  is_mvp: boolean;
  overall_before: number | null;
  overall_after: number | null;
  /** null se la partita non e' stata votata abbastanza; assente nei dati salvati da una versione precedente */
  xp?: Xp | null;
}

export interface Vote {
  voter_id: string;
  target_id: string;
  score: number;
}

export interface VotingStatus {
  member_id: string;
  can_vote: boolean;
  done: boolean;
  i_must_vote: boolean;
  /** Ha detto "stavolta non voto". Manca nei dati salvati da una versione precedente. */
  skipped?: boolean;
}

export interface RoleStats {
  played: number;
  wins: number;
  clean_sheets: number;
  conceded: number;
  rated: number;
  avg_rating: number | null;
}

export interface Stats {
  member_id: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  assists: number;
  own_goals: number;
  mvps: number;
  rated: number;
  avg_rating: number | null;
  last_rating: number | null;
  form_avg: number | null;
  form: number[];
  rating_stddev: number | null;
  overall: number | null;
  overall_delta: number | null;
  clean_sheets: number;
  conceded: number;
  roles: Partial<Record<Role, RoleStats>>;
}

export interface HistoryEntry {
  match_id: string;
  season_id: string;
  starts_at: string;
  venue: string;
  team: Side;
  played_role: Role;
  team_a_name: string;
  team_b_name: string;
  score_a: number;
  score_b: number;
  status: MatchStatus;
  goals: number;
  assists: number;
  rating: number | null;
  votes_count: number | null;
  rank: number | null;
  is_mvp: boolean;
  overall_before: number | null;
  overall_after: number | null;
  /** null se la partita non e' stata votata abbastanza; assente nei dati salvati da una versione precedente */
  xp?: Xp | null;
}

export interface Award {
  kind: AwardKind;
  member_id: string;
  value: number;
}

/** Due compagni dalla stessa parte: partite, vittorie e assist dell'uno per l'altro. */
export interface Partnership {
  a: string;
  b: string;
  played: number;
  wins: number;
  a_to_b: number;
  b_to_a: number;
}

export type RecordKind = 'win' | 'win_streak' | 'goals' | 'rating' | 'played_streak' | 'goal_streak';
export interface TeamBest {
  kind: RecordKind;
  /** Vuoto per i record di tutta la squadra. */
  member_id: string | null;
  match_id: string;
  value: number;
}

/** `played` conta tutte le partite, il resto solo quelle contro altri. */
export interface TeamRecord {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
}

export interface AuditEntry {
  id: number;
  match_id: string | null;
  actor_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AppNotification {
  id: string;
  league_id: string | null;
  match_id: string | null;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
}
