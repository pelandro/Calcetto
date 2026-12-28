-- Amici e avversari.
-- * partite fra di noi, con la formazione anche per la seconda squadra
-- * "porto un amico": chiunque aggiunge un ospite a una partita
-- * sondaggio sulla data
-- * voti correggibili finche' la votazione e' aperta
-- * link per pagare la quota e per scaricare l'app, Porcobaleno facoltativo
-- * degli altri l'app riceve l'eta', non la data di nascita
-- Le versioni gia' installate dell'app continuano a funzionare: i parametri nuovi sono tutti facoltativi.

-- ---------------------------------------------------------------- lega

alter table public.leagues
  add column pay_link text check (char_length(pay_link) <= 200 and pay_link ~ '^https://[^[:space:]]+$'),
  add column app_link text check (char_length(app_link) <= 200 and app_link ~ '^https://[^[:space:]]+$'),
  add column porcobaleno boolean not null default true;
grant update (pay_link, app_link, porcobaleno) on public.leagues to authenticated;

-- ---------------------------------------------------------------- partite

-- internal: si gioca fra di noi, quindi servono giocatori per tutte e due le squadre.
-- date_options: finche' c'e', la data e' da decidere e starts_at e' la prima proposta.
alter table public.matches
  add column internal boolean not null default false,
  add column formation_b text check (formation_b ~ '^[1-9](-[1-9]){0,4}$' and char_length(formation_b) <= 9),
  add column date_options timestamptz[] check (cardinality(date_options) between 2 and 4);
alter table public.match_series add column internal boolean not null default false;
alter table public.match_participants add column brought_by uuid references public.league_members (id) on delete set null;

-- Il posto in campo vale per i nostri; la seconda squadra ce l'ha solo quando e' fatta di noi.
alter table public.match_participants drop constraint spot_only_ours;
alter table public.match_participants add constraint spot_in_team check (spot is null or team is not null);

create or replace function private.free_spot() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.team is null or (new.team = 'B' and not exists (select 1 from public.matches m where m.id = new.match_id and m.internal)) then
    new.spot := null;
  end if;
  return new;
end $$;

create or replace view public.roster_view with (security_invoker = true) as
select p.match_id, p.member_id, p.league_id, p.response, p.responded_at, p.team, p.played_role, p.played, g.slot,
  coalesce(g.slot <= m.max_players, false) as in_squad,
  coalesce(g.slot > m.max_players, false) as waitlisted,
  p.paid_at, p.spot, p.brought_by
from public.match_participants p
join public.matches m on m.id = p.match_id
left join lateral (
  select count(*)::int as slot from public.match_participants q
  where q.match_id = p.match_id and q.response = 'going'
    and (q.going_since, q.member_id) <= (p.going_since, p.member_id)
) g on p.response = 'going';

-- Degli altri esce l'eta', non il giorno: la data e' di comodo e da' gli stessi anni, anche alle app vecchie.
create or replace view public.members_view with (security_invoker = true) as
select m.id, m.league_id, m.user_id, m.role, m.status, m.joined_at,
  m.user_id is null as is_guest,
  coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.full_name), ''), m.guest_name, 'Giocatore') as name,
  p.full_name, p.avatar_path, p.jersey_number, p.secondary_role, p.bio,
  coalesce(p.primary_role, m.guest_role, 'JOL') as primary_role,
  case when m.user_id = (select auth.uid()) then p.birth_date
       else (current_date - make_interval(years => extract(year from age(current_date, p.birth_date))::int) - interval '1 day')::date
  end as birth_date,
  p.tag, p.foot,
  exists (select 1 from public.match_participants x where x.member_id = m.id and x.played) as has_played,
  coalesce(p.card_style, 'classic') as card_style
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- Le proposte di un sondaggio: in ordine, senza doppioni, tutte nel futuro.
create function private.poll_options(p_options timestamptz[]) returns timestamptz[]
language plpgsql set search_path = '' as $$
declare r timestamptz[]; o timestamptz;
begin
  select array_agg(distinct date_trunc('minute', x) order by date_trunc('minute', x)) into r from unnest(p_options) x where x is not null;
  if coalesce(cardinality(r), 0) not between 2 and 4 then perform private.fail('bad_poll', 'Proponi da due a quattro date diverse.'); end if;
  foreach o in array r loop
    if o <= now() then perform private.fail('bad_date', 'Le date proposte devono essere nel futuro.'); end if;
    perform private.check_date(o);
  end loop;
  return r;
end $$;

drop function public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int, int, text);
create function public.create_match(
  p_id uuid, p_league uuid, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_repeat_weeks int default null, p_fee_cents int default null, p_opponent text default null,
  p_internal boolean default false, p_date_options timestamptz[] default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.league_members := private.require_member(p_league, 'organizer'); s uuid; ser uuid; tz text; loc timestamp;
  inside boolean := coalesce(p_internal, false); options timestamptz[]; kickoff timestamptz := p_starts_at;
begin
  if exists (select 1 from public.matches where id = p_id and league_id = p_league) then return p_id; end if;
  if p_date_options is not null then
    if p_repeat_weeks is not null then perform private.fail('bad_poll', 'Il sondaggio vale per una partita sola: togli la ripetizione.'); end if;
    options := private.poll_options(p_date_options);
    kickoff := options[1];
  end if;
  perform private.check_date(kickoff);
  select id into s from public.seasons where league_id = p_league and status = 'active' for share;
  select timezone into tz from public.leagues where id = p_league;
  loc := kickoff at time zone tz;
  if p_repeat_weeks is not null then
    insert into public.match_series (league_id, first_date, local_time, interval_weeks, duration_min, venue, address, max_players, notes, fee_cents, internal)
    values (p_league, loc::date, loc::time, p_repeat_weeks, p_duration, btrim(p_venue), nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents, inside)
    returning id into ser;
  end if;
  insert into public.matches (id, league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, fee_cents,
    internal, team_a_name, team_b_name, date_options, created_by)
  values (p_id, p_league, s, ser, case when ser is not null then loc::date end, kickoff, p_duration, btrim(p_venue),
    nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents,
    inside, case when inside then 'Chiari' else 'Noi' end,
    case when inside then 'Scuri' else coalesce(nullif(btrim(p_opponent), ''), 'Avversari') end, options, me.id);
  if options is not null then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Quando giochiamo?',
      'Ci sono ' || cardinality(options) || ' date proposte: segna quelle in cui puoi.');
  elsif kickoff > now() then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Si gioca!',
      'Convocazione per ' || private.it_when(kickoff, tz) || ', ' || btrim(p_venue) || '. Ci sei?');
  end if;
  perform private.ping(p_league, 'matches', p_id);
  return p_id;
end $$;

drop function public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean, int, text);
create function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false, p_fee_cents int default null, p_opponent text default null,
  p_internal boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; shift int;
  changes text[] := '{}'; before uuid[]; x record; rival text; ours text; inside boolean; same_size boolean; moved boolean;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata: ripristinala, poi modificala.'); end if;
  moved := m.starts_at <> p_starts_at;
  if moved then
    perform private.check_date(p_starts_at);
    if m.status <> 'scheduled' and p_starts_at > now() then
      perform private.fail('bad_date', 'Questa partita ha già un risultato: la data non può essere nel futuro.');
    end if;
  end if;
  select timezone into tz from public.leagues where id = m.league_id;
  loc := p_starts_at at time zone tz;
  inside := coalesce(p_internal, m.internal);
  -- i nomi delle squadre si cambiano solo passando da fuori a dentro o viceversa, e l'avversario quando lo si manda
  ours := case when inside = m.internal then m.team_a_name when inside then 'Chiari' else 'Noi' end;
  rival := case
    when inside then case when m.internal then m.team_b_name else 'Scuri' end
    when p_opponent is null then case when m.internal then 'Avversari' else m.team_b_name end
    else coalesce(nullif(btrim(p_opponent), ''), 'Avversari') end;
  same_size := ceil(m.max_players / 2.0) = ceil(p_max_players / 2.0);
  if moved then changes := changes || ('ora è ' || private.it_when(p_starts_at, tz)); end if;
  if m.venue <> btrim(p_venue) or m.address is distinct from nullif(btrim(p_address), '') then changes := changes || ('si gioca a ' || btrim(p_venue)); end if;
  if m.max_players <> p_max_players then changes := changes || private.versus(p_max_players); end if;
  if inside and not m.internal then changes := changes || 'si gioca fra di noi'::text;
  elsif not inside and (m.internal or m.team_b_name <> rival) then changes := changes || ('si gioca contro ' || rival); end if;
  if m.fee_cents is distinct from p_fee_cents then
    changes := changes || case when p_fee_cents is null then 'senza quota' else 'quota ' || private.euro(p_fee_cents) || ' a testa' end;
  end if;
  before := private.in_squad(p_match);
  update public.matches set starts_at = p_starts_at, duration_min = p_duration, venue = btrim(p_venue),
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents,
    internal = inside, team_a_name = ours, team_b_name = rival,
    -- il modulo vale per quel numero di giocatori: cambiandolo la formazione si rifa'
    formation = case when same_size then formation end,
    formation_b = case when same_size and inside then formation_b end,
    -- scrivere una data a mano chiude il sondaggio
    date_options = case when moved then null else date_options end
    where id = p_match;
  if moved then delete from public.date_votes where match_id = p_match; end if;
  if m.internal and not inside then
    update public.match_participants set spot = null where match_id = p_match and team = 'B' and spot is not null;
  end if;
  if m.status = 'scheduled' then
    if not same_size then
      update public.match_participants set spot = null where match_id = p_match and spot is not null;
    end if;
    perform private.squad_changed(p_match, before, null, null, me.id);
  elsif m.status = 'closed' and moved then
    -- l'Overall dipende dall'ordine delle partite
    perform private.refresh_after_change(p_match);
  end if;
  if p_whole_series and m.series_id is not null and m.status = 'scheduled' then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents, internal = inside
      where id = m.series_id;
    -- quella della settimana dopo puo' essere gia' in calendario: si sposta insieme, tenendo le risposte arrivate
    shift := loc::date - (m.starts_at at time zone tz)::date;
    for x in select id from public.matches where series_id = m.series_id and id <> p_match and status = 'scheduled'
      and starts_at > m.starts_at and starts_at > now() and abs(shift) < 7 order by starts_at for update
    loop
      before := private.in_squad(x.id);
      update public.matches y set
        occurrence_date = y.occurrence_date + shift,
        starts_at = ((y.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
        duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents,
        internal = inside,
        team_a_name = case when inside = y.internal then y.team_a_name when inside then 'Chiari' else 'Noi' end,
        team_b_name = case when inside = y.internal then y.team_b_name when inside then 'Scuri' else 'Avversari' end
        where y.id = x.id;
      perform private.squad_changed(x.id, before, null, null, me.id);
    end loop;
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  if array_length(changes, 1) > 0 and m.status = 'scheduled' and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- Piccoli ritocchi a funzioni lunghe: si cambia solo il pezzo che serve, e se non c'e' ci si ferma.
create function private.patch(p_function regproc, p_from text, p_to text) returns void
language plpgsql set search_path = '' as $$
declare def text := pg_get_functiondef(p_function);
begin
  if position(p_from in def) = 0 then raise exception '%: pezzo da cambiare non trovato', p_function; end if;
  execute replace(def, p_from, p_to);
end $$;

-- La ricorrenza porta con se' anche il "fra di noi".
select private.patch('private.generate_series_matches', 'venue, address, max_players, notes, fee_cents)',
  'venue, address, max_players, notes, fee_cents, internal, team_a_name, team_b_name)');
select private.patch('private.generate_series_matches', 's.max_players, s.notes, s.fee_cents)',
  's.max_players, s.notes, s.fee_cents, s.internal, case when s.internal then ''Chiari'' else ''Noi'' end, case when s.internal then ''Scuri'' else ''Avversari'' end)');

-- Fra di noi servono tutti i posti, non solo la nostra meta'.
select private.patch('public.call_substitutes', 'need int := (m.max_players + 1) / 2;',
  'need int := case when m.internal then m.max_players else (m.max_players + 1) / 2 end;');

-- Le partite fra di noi non entrano nel bilancio contro gli altri.
select private.patch('private.played_games', 'count(*) filter (where p.team = ''B'') * 2 <', 'not m.internal and count(*) filter (where p.team = ''B'') * 2 <');

-- Finche' la data e' da decidere non si sollecita nessuno.
select private.patch('private.run_match_jobs', 'where m.status = ''scheduled''', 'where m.date_options is null and m.status = ''scheduled''');
select private.patch('private.remind_results', 'where m.status = ''scheduled''', 'where m.date_options is null and m.status = ''scheduled''');
drop function private.patch(regproc, text, text);

-- ---------------------------------------------------------------- formazione e risultato

-- I posti di una squadra sola: nelle due lo stesso numero indica posti diversi.
create function private.spots_for(p_spots jsonb, p_members uuid[]) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(coalesce(p_spots, '{}')) where key = any (p_members::text[])
$$;

drop function public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb, boolean, text, jsonb);
create function public.save_teams(
  p_match uuid, p_version int, p_team_a uuid[], p_team_b uuid[], p_name_a text, p_name_b text, p_roles jsonb default '{}', p_notify boolean default true,
  p_formation text default null, p_spots jsonb default '{}', p_formation_b text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; squad uuid[]; was jsonb; ours uuid[]; theirs uuid[]; title text;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le squadre si cambiano dal risultato, una volta giocata la partita.'); end if;
  if p_team_a && p_team_b then perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.'); end if;
  perform private.check_spots(private.spots_for(p_spots, p_team_a));
  if m.internal then perform private.check_spots(private.spots_for(p_spots, p_team_b)); end if;
  squad := private.in_squad(p_match);
  if not (p_team_a || p_team_b) <@ squad then
    perform private.fail('not_going', 'Le presenze sono cambiate: qualcuno in squadra non è più tra i confermati.');
  end if;
  select coalesce(jsonb_object_agg(member_id, team), '{}') into was from public.match_participants where match_id = p_match and team is not null;
  update public.match_participants set
    team = case when member_id = any (p_team_a) then 'A' when member_id = any (p_team_b) then 'B' end::public.team_side,
    played_role = (p_roles ->> member_id::text)::public.player_role,
    spot = case when member_id = any (p_team_a) or (m.internal and member_id = any (p_team_b)) then (p_spots ->> member_id::text)::smallint end
    where match_id = p_match;
  update public.matches set team_a_name = btrim(p_name_a), team_b_name = btrim(p_name_b), formation = p_formation,
    formation_b = case when m.internal then p_formation_b end where id = p_match;
  if p_notify and m.starts_at > now() then
    -- solo chi entra o cambia squadra: spostare uno di ruolo non deve far squillare tutti i telefoni
    title := case was when '{}' then 'Formazione fatta' else 'Formazione cambiata' end;
    select array_agg(x) into ours from unnest(p_team_a) x where x <> me.id and was ->> x::text is distinct from 'A';
    select array_agg(x) into theirs from unnest(p_team_b) x where x <> me.id and was ->> x::text is distinct from 'B';
    if ours is not null then
      perform private.notify(ours, p_match, m.league_id, 'teams_published', title,
        case when m.internal then 'Sei nella squadra ' || btrim(p_name_a) || '.' else 'Sei in squadra: guarda dove giochi.' end);
    end if;
    if theirs is not null then
      perform private.notify(theirs, p_match, m.league_id, 'teams_published', title,
        case when m.internal then 'Sei nella squadra ' || btrim(p_name_b) || '.' else 'Questa volta giochi con ' || btrim(p_name_b) || '.' end);
    end if;
  end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

drop function public.save_result(uuid, int, uuid, int, int, jsonb, jsonb, text);
create function public.save_result(
  p_match uuid, p_version int, p_request uuid, p_score_a int, p_score_b int, p_lineup jsonb, p_goals jsonb, p_formation text default null,
  p_formation_b text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members; first_time boolean; hours int; side public.team_side; opp public.team_side;
  g jsonb; i int := 0; scorer_team public.team_side; assist_team public.team_side; old_goals jsonb; was uuid[]; now_in uuid[];
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.last_request_id = p_request then return; end if;
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata.'); end if;
  if m.starts_at > now() then perform private.fail('not_played', 'La partita non è ancora iniziata.'); end if;
  first_time := m.status = 'scheduled';

  if (select count(*) <> count(distinct x ->> 'member_id') from jsonb_array_elements(p_lineup) x) then
    perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.');
  end if;
  if not exists (select 1 from jsonb_array_elements(p_lineup) x where x ->> 'team' = 'A') then
    perform private.fail('empty_team', 'Metti almeno un giocatore nella nostra squadra.');
  end if;
  perform private.check_spots((select jsonb_object_agg(x ->> 'member_id', x -> 'spot') from jsonb_array_elements(p_lineup) x
    where x ->> 'team' = 'A' and x ->> 'spot' is not null));
  if m.internal then
    perform private.check_spots((select jsonb_object_agg(x ->> 'member_id', x -> 'spot') from jsonb_array_elements(p_lineup) x
      where x ->> 'team' = 'B' and x ->> 'spot' is not null));
  end if;
  if exists (select 1 from jsonb_array_elements(p_lineup) x where not exists (
      select 1 from public.league_members l where l.id = (x ->> 'member_id')::uuid and l.league_id = m.league_id)) then
    perform private.fail('not_member', 'Un giocatore in formazione non fa parte della lega.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) - 'id' - 'match_id' order by x.seq), '[]') into old_goals from public.goals x where x.match_id = p_match;
  select coalesce(array_agg(member_id), '{}') into was from public.match_participants where match_id = p_match and played;
  select array_agg((x ->> 'member_id')::uuid) into now_in from jsonb_array_elements(p_lineup) x;
  delete from public.goals where match_id = p_match;
  delete from public.match_ratings where match_id = p_match;
  update public.match_participants set played = false, team = null, played_role = null
    where match_id = p_match and member_id <> all (now_in);
  insert into public.match_participants (match_id, member_id, league_id, team, played_role, played, spot)
    select p_match, l.id, m.league_id, (x ->> 'team')::public.team_side,
      coalesce((x ->> 'role')::public.player_role, pr.primary_role, l.guest_role, 'JOL'), true, (x ->> 'spot')::smallint
    from jsonb_array_elements(p_lineup) x
    join public.league_members l on l.id = (x ->> 'member_id')::uuid
    left join public.profiles pr on pr.id = l.user_id
  on conflict (match_id, member_id) do update set team = excluded.team, played_role = excluded.played_role, played = true, spot = excluded.spot;

  for g in select * from jsonb_array_elements(coalesce(p_goals, '[]')) loop
    i := i + 1;
    side := (g ->> 'team')::public.team_side;
    opp := case side when 'A' then 'B' else 'A' end;
    select team into scorer_team from public.match_participants where match_id = p_match and member_id = (g ->> 'scorer_id')::uuid and played;
    select team into assist_team from public.match_participants where match_id = p_match and member_id = (g ->> 'assist_id')::uuid and played;
    if scorer_team is null or scorer_team <> (case when coalesce((g ->> 'own_goal')::boolean, false) then opp else side end) then
      perform private.fail('bad_scorer', 'Un marcatore non gioca nella squadra a cui hai assegnato il gol.');
    end if;
    if (g ->> 'assist_id') is not null and assist_team is distinct from side then
      perform private.fail('bad_assist', 'L''assist deve arrivare da un compagno di squadra.');
    end if;
    insert into public.goals (match_id, seq, team, scorer_id, assist_id, own_goal)
      values (p_match, i, side, (g ->> 'scorer_id')::uuid, (g ->> 'assist_id')::uuid, coalesce((g ->> 'own_goal')::boolean, false));
  end loop;
  if (select count(*) from public.goals where match_id = p_match and team = 'A') > p_score_a
     or (select count(*) from public.goals where match_id = p_match and team = 'B') > p_score_b then
    perform private.fail('too_many_goals', 'Hai inserito più marcatori dei gol segnati.');
  end if;

  select voting_hours into hours from public.leagues where id = m.league_id;
  update public.matches set score_a = p_score_a, score_b = p_score_b, last_request_id = p_request, formation = coalesce(p_formation, formation),
    formation_b = case when m.internal then coalesce(p_formation_b, formation_b) end,
    date_options = null,
    status = case when first_time then 'voting' else m.status end,
    voting_opened_at = case when first_time then now() else voting_opened_at end,
    voting_closes_at = case when first_time then now() + make_interval(hours => hours) else voting_closes_at end
    where id = p_match;

  if first_time then
    perform private.audit(m.league_id, p_match, me.id, 'result_saved', jsonb_build_object('score', p_score_a || '-' || p_score_b));
    perform private.notify(array(select private.eligible_voters(p_match)), p_match, m.league_id, 'voting_open', 'Pagelle da fare',
      m.team_a_name || ' ' || p_score_a || '-' || p_score_b || ' ' || m.team_b_name || '. Vota i tuoi compagni entro '
        || private.it_when(now() + make_interval(hours => hours), (select timezone from public.leagues where id = m.league_id)) || '.');
    if not exists (select private.eligible_voters(p_match)) then perform private.finalize_voting(p_match, me.id); end if;
  else
    perform private.audit(m.league_id, p_match, me.id, 'result_corrected', jsonb_build_object(
      'from', m.score_a || '-' || m.score_b, 'to', p_score_a || '-' || p_score_b, 'previous_goals', old_goals,
      'removed', to_jsonb(array(select x from unnest(was) x where x <> all (now_in))),
      'added', to_jsonb(array(select x from unnest(now_in) x where x <> all (was)))));
    if m.status = 'closed' then perform private.refresh_after_change(p_match);
    else perform private.finalize_if_complete(p_match); end if;
  end if;
  perform private.ping(m.league_id, 'results', p_match);
end $$;

-- ---------------------------------------------------------------- porto un amico

-- Chiunque aggiunge un ospite alla partita: entra in coda come gli altri. Lo stesso nome e' lo stesso ospite.
create function public.bring_friend(p_match uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id);
  n text := btrim(coalesce(p_name, ''));
  friend uuid; account uuid; before uuid[];
begin
  if char_length(n) not between 1 and 24 then perform private.fail('bad_name', 'Il nome deve avere da 1 a 24 caratteri.'); end if;
  if m.status <> 'scheduled' or m.starts_at <= now() then perform private.fail('bad_state', 'La partita è già cominciata.'); end if;
  select v.id, v.user_id into friend, account from public.members_view v
    where v.league_id = m.league_id and v.status = 'active' and lower(btrim(v.name)) = lower(n)
    order by v.is_guest desc, v.joined_at limit 1;
  if account is not null then
    perform private.fail('name_taken', 'In squadra c''è già ' || n || ' con il suo account. Aggiungi il cognome.');
  end if;
  if friend is not null and exists (select 1 from public.match_participants where match_id = p_match and member_id = friend and response = 'going') then
    perform private.fail('already_in', n || ' è già fra i confermati.');
  end if;
  if (select count(*) from public.match_participants where match_id = p_match and brought_by = me.id and response = 'going') >= 3 then
    perform private.fail('too_many', 'Si possono portare al massimo tre amici a partita.');
  end if;
  if friend is null then
    insert into public.league_members (league_id, guest_name, guest_role) values (m.league_id, n, 'JOL') returning id into friend;
    perform private.ping(m.league_id, 'members');
  end if;
  before := private.in_squad(p_match);
  insert into public.match_participants (match_id, member_id, league_id, response, going_since, responded_at, brought_by)
  values (p_match, friend, m.league_id, 'going', clock_timestamp(), now(), me.id)
  on conflict (match_id, member_id) do update set
    response = 'going', going_since = excluded.going_since, responded_at = excluded.responded_at, brought_by = excluded.brought_by;
  perform private.squad_changed(p_match, before, null, null, me.id);
  perform private.ping(m.league_id, 'roster', p_match);
  return friend;
end $$;

-- Lo toglie chi l'ha portato, o chi organizza. Un ospite creato da quell'aggiunta, e senza altra storia, sparisce del tutto.
create function public.remove_friend(p_match uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id);
  p public.match_participants; before uuid[]; gone text;
begin
  select * into p from public.match_participants where match_id = p_match and member_id = p_member;
  if p.member_id is null or p.brought_by is null then perform private.fail('not_friend', 'Questo giocatore non è stato portato da nessuno.'); end if;
  if p.brought_by <> me.id then me := private.require_member(m.league_id, 'organizer'); end if;
  if m.status <> 'scheduled' or m.starts_at <= now() then perform private.fail('bad_state', 'La partita è già cominciata.'); end if;
  before := private.in_squad(p_match);
  select name into gone from public.members_view where id = p_member;
  delete from public.match_participants where match_id = p_match and member_id = p_member;
  perform private.squad_changed(p_match, before, p_member, gone, me.id);
  -- creato insieme a questa presenza, cioe' proprio da bring_friend: l'ora e' la stessa
  delete from public.league_members l where l.id = p_member and l.user_id is null and l.joined_at = p.responded_at
    and not exists (select 1 from public.match_participants x where x.member_id = l.id)
    and not exists (select 1 from public.guest_claims c where c.member_id = l.id);
  if found then perform private.ping(m.league_id, 'members'); end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

-- ---------------------------------------------------------------- sondaggio sulla data

create table public.date_votes (
  match_id uuid not null,
  member_id uuid not null,
  league_id uuid not null,
  picks timestamptz[] not null default '{}',
  voted_at timestamptz not null default now(),
  primary key (match_id, member_id),
  foreign key (match_id, league_id) references public.matches (id, league_id) on delete cascade,
  foreign key (member_id, league_id) references public.league_members (id, league_id) on delete cascade
);
alter table public.date_votes enable row level security;
revoke all on public.date_votes from anon, authenticated;
grant select on public.date_votes to authenticated;
create policy "date proposte" on public.date_votes for select to authenticated using (league_id in (select private.my_leagues()));

-- Apre o cambia il sondaggio. p_options vuoto o nullo: lo chiude lasciando la data che c'e'.
create function public.set_date_poll(p_match uuid, p_options timestamptz[]) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; options timestamptz[];
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.status <> 'scheduled' or (m.date_options is null and m.starts_at <= now()) then
    perform private.fail('bad_state', 'Il sondaggio si apre solo per una partita ancora da giocare.');
  end if;
  if coalesce(cardinality(p_options), 0) = 0 then
    update public.matches set date_options = null where id = p_match;
    delete from public.date_votes where match_id = p_match;
  else
    options := private.poll_options(p_options);
    update public.matches set date_options = options, starts_at = options[1] where id = p_match;
    update public.date_votes set picks = array(select x from unnest(picks) x where x = any (options)) where match_id = p_match;
    if m.date_options is distinct from options then
      perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Quando giochiamo?',
        'Ci sono ' || cardinality(options) || ' date proposte: segna quelle in cui puoi.');
    end if;
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- Le date in cui posso: si puo' cambiare idea finche' il sondaggio e' aperto. Nessuna data e' una risposta.
create function public.vote_date(p_match uuid, p_picks timestamptz[]) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id);
begin
  if m.status <> 'scheduled' or m.date_options is null then perform private.fail('bad_state', 'La data è già stata decisa.'); end if;
  if not coalesce(p_picks, '{}') <@ m.date_options then perform private.fail('bad_date', 'Le date proposte sono cambiate: ricontrolla.'); end if;
  insert into public.date_votes (match_id, member_id, league_id, picks) values (p_match, me.id, m.league_id, coalesce(p_picks, '{}'))
  on conflict (match_id, member_id) do update set picks = excluded.picks, voted_at = now();
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

create function public.choose_date(p_match uuid, p_starts_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text;
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.status <> 'scheduled' or m.date_options is null then perform private.fail('bad_state', 'La data è già stata decisa.'); end if;
  if p_starts_at is null or not p_starts_at = any (m.date_options) then perform private.fail('bad_date', 'Scegli una delle date proposte.'); end if;
  if p_starts_at <= now() then perform private.fail('bad_date', 'Questa data è già passata.'); end if;
  update public.matches set starts_at = p_starts_at, date_options = null where id = p_match;
  delete from public.date_votes where match_id = p_match;
  select timezone into tz from public.leagues where id = m.league_id;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', jsonb_build_array('ora è ' || private.it_when(p_starts_at, tz))));
  perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Data decisa',
    'Si gioca ' || private.it_when(p_starts_at, tz) || ', ' || m.venue || '. Ci sei?');
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- ---------------------------------------------------------------- voti correggibili

-- Finche' la votazione e' aperta si puo' rimandare la scheda. Cio' che si e' promesso sulla riservatezza resta.
drop function public.submit_ballot(uuid, uuid, jsonb, public.vote_visibility);
create function public.submit_ballot(
  p_match uuid, p_request uuid, p_votes jsonb, p_visibility public.vote_visibility default 'secret', p_replace boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id); missing uuid[]; given uuid[];
begin
  -- stesso invio ritentato dopo una caduta di rete: gia' fatto
  if exists (select 1 from public.ballots where match_id = p_match and voter_id = me.id and request_id = p_request) then return; end if;
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  if me.id not in (select private.eligible_voters(p_match)) then
    perform private.fail('not_player', 'Può votare solo chi ha giocato.');
  end if;
  if p_replace then delete from public.votes where match_id = p_match and voter_id = me.id; end if;
  select coalesce(array_agg(x), '{}') into missing from private.missing_targets(p_match, me.id) x;
  if cardinality(missing) = 0 then perform private.fail('already_voted', 'Hai già votato questa partita.'); end if;
  select array_agg((v ->> 'member_id')::uuid) into given from jsonb_array_elements(p_votes) v;
  if me.id = any (given) then perform private.fail('self_vote', 'Non puoi votare te stesso.'); end if;
  if not (given <@ missing) then
    perform private.fail('bad_target', 'I giocatori di questa partita sono cambiati. Ricontrolla i voti e invia di nuovo.');
  end if;
  if not (missing <@ given) or cardinality(given) <> cardinality(missing) then
    perform private.fail('incomplete', 'Mancano dei voti: servono tutti i compagni in campo.');
  end if;
  if exists (select 1 from jsonb_array_elements(p_votes) v
    where (v ->> 'score') is null or (v ->> 'score')::numeric not between 4 and 10 or (v ->> 'score')::numeric * 2 <> trunc((v ->> 'score')::numeric * 2)) then
    perform private.fail('bad_score', 'I voti vanno da 4 a 10, di mezzo in mezzo.');
  end if;
  -- mai piu' aperta della partita, ne' di quanto promesso con una scheda precedente
  insert into public.ballots (match_id, voter_id, request_id, visibility) values (p_match, me.id, p_request, least(p_visibility, m.vote_visibility))
    on conflict (match_id, voter_id) do update set request_id = excluded.request_id, submitted_at = now(),
      visibility = least(ballots.visibility, excluded.visibility);
  insert into public.votes (match_id, voter_id, target_id, score)
    select p_match, me.id, (v ->> 'member_id')::uuid, (v ->> 'score')::numeric from jsonb_array_elements(p_votes) v;
  perform private.ping(m.league_id, 'ballot', p_match);
  perform private.finalize_if_complete(p_match);
end $$;

-- I voti che ho dato, per poterli correggere. Solo i miei e solo a votazione aperta.
create function public.get_my_ballot(p_match uuid) returns table (target_id uuid, score numeric)
language plpgsql stable security definer set search_path = '' as $$
declare m public.matches; me public.league_members;
begin
  select * into m from public.matches where id = p_match;
  me := private.require_member(m.league_id);
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  return query select v.target_id, v.score from public.votes v where v.match_id = p_match and v.voter_id = me.id;
end $$;

-- ---------------------------------------------------------------- permessi

do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int, int, text, boolean, timestamptz[])'::regprocedure,
    'public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean, int, text, boolean)'::regprocedure,
    'public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb, boolean, text, jsonb, text)'::regprocedure,
    'public.save_result(uuid, int, uuid, int, int, jsonb, jsonb, text, text)'::regprocedure,
    'public.submit_ballot(uuid, uuid, jsonb, public.vote_visibility, boolean)'::regprocedure,
    'public.get_my_ballot(uuid)'::regprocedure, 'public.bring_friend(uuid, text)'::regprocedure, 'public.remove_friend(uuid, uuid)'::regprocedure,
    'public.set_date_poll(uuid, timestamptz[])'::regprocedure, 'public.vote_date(uuid, timestamptz[])'::regprocedure,
    'public.choose_date(uuid, timestamptz)'::regprocedure] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke execute on function private.poll_options(timestamptz[]), private.spots_for(jsonb, uuid[]) from public;
