-- Terzo Tempo: tipi, tabelle, vincoli.
-- Principio: si salvano solo i fatti (presenze, gol, voti). Statistiche, classifiche e
-- posti disponibili sono sempre calcolati, cosi' non possono andare fuori sincrono.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.player_role as enum ('POR', 'DIF', 'CEN', 'ATT', 'JOL');
create type public.member_role as enum ('admin', 'organizer', 'member');
create type public.member_status as enum ('active', 'left', 'removed');
create type public.season_status as enum ('active', 'archived');
create type public.match_status as enum ('scheduled', 'voting', 'closed', 'cancelled');
create type public.rsvp as enum ('going', 'maybe', 'out');
create type public.team_side as enum ('A', 'B');
create type public.award_kind as enum (
  'best_player', 'top_scorer', 'top_assist', 'most_mvp', 'most_present', 'most_consistent', 'best_keeper'
);
create type public.notification_kind as enum (
  'match_created', 'match_updated', 'match_cancelled', 'waitlist_promoted', 'player_dropped',
  'teams_published', 'rsvp_reminder', 'match_reminder', 'voting_open', 'voting_reminder',
  'results_published', 'season_closed'
);

-- ---------------------------------------------------------------- persone

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 60),
  nickname text check (char_length(nickname) between 1 and 24),
  avatar_path text,
  jersey_number smallint check (jersey_number between 0 and 99),
  primary_role public.player_role,
  secondary_role public.player_role,
  bio text check (char_length(bio) <= 160),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (secondary_role is null or secondary_role <> primary_role),
  -- la foto sta sempre nella cartella del proprietario
  check (avatar_path is null or avatar_path like id::text || '/%')
);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  match_new boolean not null default true,
  match_changes boolean not null default true,
  reminders boolean not null default true,
  voting boolean not null default true,
  results boolean not null default true
);

create table public.push_tokens (
  token text primary key check (token like 'Expo%PushToken[%' and char_length(token) < 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

-- ---------------------------------------------------------------- leghe

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  invite_code text not null unique,
  timezone text not null default 'Europe/Rome',
  -- partite votate necessarie per entrare nelle classifiche basate sulla media
  ranking_min_matches smallint not null default 5 check (ranking_min_matches between 1 and 30),
  -- la votazione si chiude da sola dopo voting_hours; a mano solo dopo voting_min_hours
  voting_hours smallint not null default 48 check (voting_hours between 6 and 168),
  voting_min_hours smallint not null default 12 check (voting_min_hours between 0 and 168),
  -- sotto 3 votanti la media rivelerebbe i singoli voti: il minimo non e' negoziabile
  min_ballots smallint not null default 3 check (min_ballots between 3 and 10),
  created_at timestamptz not null default now(),
  check (voting_min_hours <= voting_hours)
);

-- Un membro e' il "tesserato" della lega. Tutto lo storico punta qui e non all'account:
-- cosi' esistono gli ospiti senza account e chi cancella l'account non buca le partite altrui.
create table public.league_members (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  role public.member_role not null default 'member',
  status public.member_status not null default 'active',
  guest_name text check (char_length(btrim(guest_name)) between 1 and 24),
  guest_role public.player_role,
  joined_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (league_id, user_id),
  unique (id, league_id),
  check (user_id is not null or guest_name is not null),
  check (user_id is not null or role = 'member')
);
create index on public.league_members (user_id) where user_id is not null;

create table public.guest_claims (
  member_id uuid primary key references public.league_members (id) on delete cascade,
  league_id uuid not null references public.leagues (id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  status public.season_status not null default 'active',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (id, league_id),
  check ((status = 'archived') = (ended_at is not null))
);
create unique index one_active_season on public.seasons (league_id) where status = 'active';

-- ---------------------------------------------------------------- partite

create table public.match_series (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  first_date date not null,
  local_time time not null,
  interval_weeks smallint not null check (interval_weeks between 1 and 4),
  duration_min smallint not null,
  venue text not null,
  address text,
  max_players smallint not null,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.match_series (league_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  season_id uuid not null,
  series_id uuid references public.match_series (id) on delete set null,
  occurrence_date date,
  starts_at timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 20 and 240),
  venue text not null check (char_length(btrim(venue)) between 1 and 60),
  address text check (char_length(address) <= 160),
  max_players smallint not null default 10 check (max_players between 4 and 30),
  notes text check (char_length(notes) <= 500),
  status public.match_status not null default 'scheduled',
  status_before_cancel public.match_status,
  cancel_reason text check (char_length(cancel_reason) <= 160),
  team_a_name text not null default 'Chiari' check (char_length(btrim(team_a_name)) between 1 and 20),
  team_b_name text not null default 'Scuri' check (char_length(btrim(team_b_name)) between 1 and 20),
  score_a smallint check (score_a between 0 and 99),
  score_b smallint check (score_b between 0 and 99),
  voting_opened_at timestamptz,
  voting_closes_at timestamptz,
  voting_closed_at timestamptz,
  created_by uuid references public.league_members (id) on delete set null,
  -- controllo ottimistico: chi salva deve partire dall'ultima versione
  version integer not null default 1,
  last_request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, league_id),
  unique (series_id, occurrence_date),
  foreign key (season_id, league_id) references public.seasons (id, league_id),
  check ((score_a is null) = (score_b is null)),
  check (status not in ('voting', 'closed') or score_a is not null),
  check (status <> 'voting' or voting_closes_at is not null)
);
create index on public.matches (league_id, starts_at desc);
create index on public.matches (season_id);
create index on public.matches (status, voting_closes_at);

-- Nessuna riga = non ha ancora risposto. `played` lo decide solo il risultato.
create table public.match_participants (
  match_id uuid not null,
  member_id uuid not null,
  league_id uuid not null,
  response public.rsvp,
  going_since timestamptz,
  responded_at timestamptz,
  team public.team_side,
  played_role public.player_role,
  played boolean not null default false,
  primary key (match_id, member_id),
  -- le chiavi composte rendono impossibile mescolare giocatori di leghe diverse
  foreign key (match_id, league_id) references public.matches (id, league_id) on delete cascade,
  foreign key (member_id, league_id) references public.league_members (id, league_id) on delete cascade,
  check ((response = 'going') = (going_since is not null) or response is null),
  check (not played or (team is not null and played_role is not null))
);
create index on public.match_participants (member_id);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  seq smallint not null,
  -- squadra a cui il gol viene assegnato (nell'autogol non e' quella di chi segna)
  team public.team_side not null,
  scorer_id uuid not null,
  assist_id uuid,
  own_goal boolean not null default false,
  unique (match_id, seq),
  foreign key (match_id, scorer_id) references public.match_participants (match_id, member_id) on delete cascade,
  foreign key (match_id, assist_id) references public.match_participants (match_id, member_id),
  check (assist_id is null or assist_id <> scorer_id),
  check (not own_goal or assist_id is null)
);
create index on public.goals (scorer_id);
create index on public.goals (assist_id);

-- ---------------------------------------------------------------- pagelle

-- Chi ha votato e' pubblico nella lega; cosa ha votato non lo legge nessuno (vedi policy).
create table public.ballots (
  match_id uuid not null,
  voter_id uuid not null,
  request_id uuid not null,
  submitted_at timestamptz not null default now(),
  primary key (match_id, voter_id),
  foreign key (match_id, voter_id) references public.match_participants (match_id, member_id) on delete cascade
);

create table public.votes (
  match_id uuid not null,
  voter_id uuid not null,
  target_id uuid not null,
  score numeric(3, 1) not null check (score between 4 and 10 and score * 2 = trunc(score * 2)),
  primary key (match_id, voter_id, target_id),
  foreign key (match_id, voter_id) references public.ballots (match_id, voter_id) on delete cascade,
  foreign key (match_id, target_id) references public.match_participants (match_id, member_id) on delete cascade,
  constraint no_self_vote check (voter_id <> target_id)
);
create index on public.votes (match_id, target_id);

-- Fotografia della pagella chiusa. rating nullo = senza voto (troppi pochi votanti).
create table public.match_ratings (
  match_id uuid not null,
  member_id uuid not null,
  rating numeric(4, 2) check (rating between 4 and 10),
  votes_count smallint not null default 0,
  rank smallint,
  is_mvp boolean not null default false,
  overall_before numeric(5, 2),
  overall_after numeric(5, 2),
  season_overall_after numeric(5, 2),
  primary key (match_id, member_id),
  foreign key (match_id, member_id) references public.match_participants (match_id, member_id) on delete cascade
);
create index on public.match_ratings (member_id);

create table public.season_awards (
  season_id uuid not null references public.seasons (id) on delete cascade,
  member_id uuid not null references public.league_members (id) on delete cascade,
  kind public.award_kind not null,
  value numeric not null,
  primary key (season_id, kind, member_id)
);
create index on public.season_awards (member_id);

-- ---------------------------------------------------------------- servizio

create table public.audit_log (
  id bigint generated always as identity primary key,
  league_id uuid not null references public.leagues (id) on delete cascade,
  match_id uuid references public.matches (id) on delete cascade,
  actor_id uuid references public.league_members (id) on delete set null,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_log (league_id, created_at desc);
create index on public.audit_log (match_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  league_id uuid references public.leagues (id) on delete cascade,
  match_id uuid references public.matches (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null,
  body text not null,
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_state text not null default 'pending' check (push_state in ('pending', 'sent', 'skipped', 'failed')),
  push_attempts smallint not null default 0,
  unique (user_id, dedupe_key)
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (created_at) where push_state = 'pending';

create table private.push_batches (
  request_id bigint primary key,
  kind text not null check (kind in ('send', 'receipts')),
  tokens text[] not null default '{}',
  notification_ids uuid[] not null default '{}',
  -- ticket Expo -> token, per sapere quale dispositivo eliminare
  tickets jsonb not null default '{}',
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create table private.push_tickets (
  ticket_id text primary key,
  token text not null,
  created_at timestamptz not null default now()
);
