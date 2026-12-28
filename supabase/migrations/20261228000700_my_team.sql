-- L'app e' della nostra squadra. La squadra A siamo noi, la B sono gli altri: contano solo per il risultato,
-- e ci si puo' mettere chi dei nostri quella volta gioca con loro.
-- * formazione con modulo e posizioni, * avversari senza giocatori, * durata libera
-- * partite modificabili anche dopo il risultato, ed eliminabili, * eta', sigla, piede e altezza sulla carta
-- Le versioni gia' installate dell'app continuano a funzionare: i parametri nuovi sono tutti facoltativi.

-- ---------------------------------------------------------------- partite

alter table public.matches drop constraint matches_duration_min_check;
alter table public.matches add constraint matches_duration_min_check check (duration_min between 10 and 300);
alter table public.matches alter column team_a_name set default 'Noi', alter column team_b_name set default 'Avversari';
-- linee dalla difesa in avanti, senza il portiere: 3-3-2
alter table public.matches add column formation text check (formation ~ '^[1-9](-[1-9]){0,4}$' and char_length(formation) <= 9);
update public.matches m set team_a_name = 'Noi', team_b_name = 'Avversari'
  where status = 'scheduled' and team_a_name = 'Chiari' and team_b_name = 'Scuri'
    and not exists (select 1 from public.match_participants p where p.match_id = m.id and p.team is not null);

-- Posto in campo: 0 la porta, poi linea per linea da sinistra a destra. Vuoto = in panchina, o mai scelto.
alter table public.match_participants add column spot smallint check (spot between 0 and 14);
alter table public.match_participants add constraint spot_only_ours check (spot is null or team = 'A');

-- Chi lascia la squadra lascia anche il posto, da qualunque funzione passi.
create function private.free_spot() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.team is distinct from 'A' then new.spot := null; end if;
  return new;
end $$;
create trigger participant_spot before insert or update on public.match_participants for each row
  when (new.spot is not null) execute function private.free_spot();

create or replace view public.roster_view with (security_invoker = true) as
select p.match_id, p.member_id, p.league_id, p.response, p.responded_at, p.team, p.played_role, p.played, g.slot,
  coalesce(g.slot <= m.max_players, false) as in_squad,
  coalesce(g.slot > m.max_players, false) as waitlisted,
  p.paid_at, p.spot
from public.match_participants p
join public.matches m on m.id = p.match_id
left join lateral (
  select count(*)::int as slot from public.match_participants q
  where q.match_id = p.match_id and q.response = 'going'
    and (q.going_since, q.member_id) <= (p.going_since, p.member_id)
) g on p.response = 'going';

-- "9 contro 9" dai posti in campo delle due squadre
create function private.versus(p_max int) returns text language sql immutable set search_path = '' as $$
  select ceil(p_max / 2.0)::int || ' contro ' || ceil(p_max / 2.0)::int
$$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.squad_changed'::regproc);
  n := replace(d, 'cardinality(after) || '' su '' || m.max_players || ''.''', 'cardinality(after) || '', si gioca '' || private.versus(m.max_players) || ''.''');
  if n = d then raise exception 'squad_changed non riconosciuta'; end if;
  execute n;
end $$;

-- Unendo un ospite al suo profilo passa anche il posto in campo.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.merge_members'::regproc);
  n := replace(d, 'p.played_role, p.paid_at,', 'p.played_role, p.paid_at, p.spot,');
  n := replace(n, 'played_role, played, paid_at)', 'played_role, played, paid_at, spot)');
  n := replace(n, 'r.played_role, r.played, r.paid_at);', 'r.played_role, r.played, r.paid_at, r.spot);');
  n := replace(n, 'set team = r.team, played_role = r.played_role, played = true,', 'set team = r.team, played_role = r.played_role, spot = r.spot, played = true,');
  if length(n) - length(d) <> 37 then raise exception 'merge_members non riconosciuta: % caratteri', length(n) - length(d); end if;
  execute n;
end $$;

drop function public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int, int);
create function public.create_match(
  p_id uuid, p_league uuid, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_repeat_weeks int default null, p_fee_cents int default null, p_opponent text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league, 'organizer'); s uuid; ser uuid; tz text; loc timestamp;
begin
  if exists (select 1 from public.matches where id = p_id and league_id = p_league) then return p_id; end if;
  perform private.check_date(p_starts_at);
  select id into s from public.seasons where league_id = p_league and status = 'active' for share;
  select timezone into tz from public.leagues where id = p_league;
  loc := p_starts_at at time zone tz;
  if p_repeat_weeks is not null then
    insert into public.match_series (league_id, first_date, local_time, interval_weeks, duration_min, venue, address, max_players, notes, fee_cents)
    values (p_league, loc::date, loc::time, p_repeat_weeks, p_duration, btrim(p_venue), nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents)
    returning id into ser;
  end if;
  insert into public.matches (id, league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, fee_cents, team_b_name, created_by)
  values (p_id, p_league, s, ser, case when ser is not null then loc::date end, p_starts_at, p_duration, btrim(p_venue),
    nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents, coalesce(nullif(btrim(p_opponent), ''), 'Avversari'), me.id);
  if p_starts_at > now() then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Si gioca!',
      'Convocazione per ' || private.it_when(p_starts_at, tz) || ', ' || btrim(p_venue) || '. Ci sei?');
  end if;
  perform private.ping(p_league, 'matches', p_id);
  return p_id;
end $$;

-- Anche a partita giocata si correggono giorno, campo, durata e avversari. Il risultato passa sempre da save_result.
-- p_opponent nullo = non toccarlo.
drop function public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean, int);
create function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false, p_fee_cents int default null, p_opponent text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; shift int;
  changes text[] := '{}'; before uuid[]; x record; rival text;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata: ripristinala, poi modificala.'); end if;
  if m.starts_at <> p_starts_at then
    perform private.check_date(p_starts_at);
    if m.status <> 'scheduled' and p_starts_at > now() then
      perform private.fail('bad_date', 'Questa partita ha già un risultato: la data non può essere nel futuro.');
    end if;
  end if;
  select timezone into tz from public.leagues where id = m.league_id;
  loc := p_starts_at at time zone tz;
  rival := case when p_opponent is null then m.team_b_name else coalesce(nullif(btrim(p_opponent), ''), 'Avversari') end;
  if m.starts_at <> p_starts_at then changes := changes || ('ora è ' || private.it_when(p_starts_at, tz)); end if;
  if m.venue <> btrim(p_venue) or m.address is distinct from nullif(btrim(p_address), '') then changes := changes || ('si gioca a ' || btrim(p_venue)); end if;
  if m.max_players <> p_max_players then changes := changes || private.versus(p_max_players); end if;
  if m.team_b_name <> rival then changes := changes || ('si gioca contro ' || rival); end if;
  if m.fee_cents is distinct from p_fee_cents then
    changes := changes || case when p_fee_cents is null then 'senza quota' else 'quota ' || private.euro(p_fee_cents) || ' a testa' end;
  end if;
  before := private.in_squad(p_match);
  update public.matches set starts_at = p_starts_at, duration_min = p_duration, venue = btrim(p_venue),
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents, team_b_name = rival,
    -- il modulo vale per quel numero di giocatori: cambiandolo la formazione si rifa'
    formation = case when ceil(max_players / 2.0) = ceil(p_max_players / 2.0) then formation end
    where id = p_match;
  if m.status = 'scheduled' then
    if ceil(m.max_players / 2.0) <> ceil(p_max_players / 2.0) then
      update public.match_participants set spot = null where match_id = p_match and spot is not null;
    end if;
    perform private.squad_changed(p_match, before, null, null, me.id);
  elsif m.status = 'closed' and m.starts_at <> p_starts_at then
    -- l'Overall dipende dall'ordine delle partite
    perform private.refresh_after_change(p_match);
  end if;
  if p_whole_series and m.series_id is not null and m.status = 'scheduled' then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents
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
        duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents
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

-- Elimina una partita registrata per sbaglio, con presenze, gol e voti. Se era giocata cambia i numeri di tutti,
-- quindi serve almeno il vice. Nel registro resta scritto chi l'ha tolta e com'era finita.
create function public.delete_match(p_match uuid, p_stop_series boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text; others int := 0;
begin
  me := private.require_member(m.league_id, case when m.score_a is null then 'organizer' else 'vice' end::public.member_role);
  select timezone into tz from public.leagues where id = m.league_id;
  if m.series_id is not null then
    if p_stop_series then
      update public.match_series set active = false where id = m.series_id;
      delete from public.matches where series_id = m.series_id and status = 'scheduled' and id <> p_match and starts_at > greatest(now(), m.starts_at);
      get diagnostics others = row_count;
    else
      -- altrimenti la ricorrenza la ricreerebbe da sola
      update public.match_series set first_date = greatest(first_date, m.occurrence_date + interval_weeks * 7) where id = m.series_id;
    end if;
  end if;
  delete from public.matches where id = p_match;
  if m.score_a is not null then
    perform private.recompute_overalls(m.league_id);
    perform private.store_awards(s.id) from public.seasons s where s.id = m.season_id and s.status = 'archived';
  end if;
  perform private.audit(m.league_id, null, me.id, 'match_deleted', jsonb_build_object(
    'when', private.it_when(m.starts_at, tz), 'venue', m.venue, 'score', m.score_a || '-' || m.score_b));
  if m.status = 'scheduled' and m.starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), null, m.league_id, 'match_cancelled', 'Partita annullata',
      'Quella di ' || private.it_when(m.starts_at, tz) || ' non si gioca.' || case when others > 0 then ' Annullate anche le prossime.' else '' end);
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- ---------------------------------------------------------------- formazione

-- I posti arrivano come {tesserato: posto}. Vale solo per i nostri, e in ogni posto ne sta uno.
create function private.check_spots(p_spots jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if (select count(*) <> count(distinct value) from jsonb_each_text(coalesce(p_spots, '{}'))) then
    raise exception using errcode = 'P0001', message = 'Due giocatori sono finiti nello stesso posto in campo.', hint = 'same_spot';
  end if;
end $$;

drop function public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb, boolean);
create function public.save_teams(
  p_match uuid, p_version int, p_team_a uuid[], p_team_b uuid[], p_name_a text, p_name_b text, p_roles jsonb default '{}', p_notify boolean default true,
  p_formation text default null, p_spots jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; squad uuid[]; was jsonb; ours uuid[]; theirs uuid[]; title text;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le squadre si cambiano dal risultato, una volta giocata la partita.'); end if;
  if p_team_a && p_team_b then perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.'); end if;
  perform private.check_spots(p_spots);
  squad := private.in_squad(p_match);
  if not (p_team_a || p_team_b) <@ squad then
    perform private.fail('not_going', 'Le presenze sono cambiate: qualcuno in squadra non è più tra i confermati.');
  end if;
  select coalesce(jsonb_object_agg(member_id, team), '{}') into was from public.match_participants where match_id = p_match and team is not null;
  update public.match_participants set
    team = case when member_id = any (p_team_a) then 'A' when member_id = any (p_team_b) then 'B' end::public.team_side,
    played_role = (p_roles ->> member_id::text)::public.player_role,
    spot = case when member_id = any (p_team_a) then (p_spots ->> member_id::text)::smallint end
    where match_id = p_match;
  update public.matches set team_a_name = btrim(p_name_a), team_b_name = btrim(p_name_b), formation = p_formation where id = p_match;
  if p_notify and m.starts_at > now() then
    -- solo chi entra o cambia squadra: spostare uno di ruolo non deve far squillare tutti i telefoni
    title := case was when '{}' then 'Formazione fatta' else 'Formazione cambiata' end;
    select array_agg(x) into ours from unnest(p_team_a) x where x <> me.id and was ->> x::text is distinct from 'A';
    select array_agg(x) into theirs from unnest(p_team_b) x where x <> me.id and was ->> x::text is distinct from 'B';
    if ours is not null then
      perform private.notify(ours, p_match, m.league_id, 'teams_published', title, 'Sei in squadra: guarda dove giochi.');
    end if;
    if theirs is not null then
      perform private.notify(theirs, p_match, m.league_id, 'teams_published', title, 'Questa volta giochi con ' || btrim(p_name_b) || '.');
    end if;
  end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

-- ---------------------------------------------------------------- risultato

-- Come prima, tranne tre cose: gli avversari possono non avere giocatori, ogni nostro puo' avere un posto in campo,
-- e il modulo si salva insieme. p_formation nullo = resta quello che c'era.
drop function public.save_result(uuid, int, uuid, int, int, jsonb, jsonb);
create function public.save_result(
  p_match uuid, p_version int, p_request uuid, p_score_a int, p_score_b int, p_lineup jsonb, p_goals jsonb, p_formation text default null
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
    status = case when first_time then 'voting' else m.status end,
    voting_opened_at = case when first_time then now() else voting_opened_at end,
    voting_closes_at = case when first_time then now() + make_interval(hours => hours) else voting_closes_at end
    where id = p_match;

  if first_time then
    perform private.audit(m.league_id, p_match, me.id, 'result_saved', jsonb_build_object('score', p_score_a || '-' || p_score_b));
    perform private.notify(array(select private.eligible_voters(p_match)), p_match, m.league_id, 'voting_open', 'Pagelle da fare',
      m.team_a_name || ' ' || p_score_a || '-' || p_score_b || ' ' || m.team_b_name || '. Vota i tuoi compagni.');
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

-- ---------------------------------------------------------------- carta

-- Tutto facoltativo. Il numero di maglia (jersey_number) non si usa piu': la colonna resta finche' ci sono
-- in giro versioni dell'app che la scrivono.
alter table public.profiles
  add column birth_date date check (birth_date between '1920-01-01' and '2100-01-01'),
  add column tag text check (tag ~ '^[A-Z0-9]{2,4}$'),
  add column foot text check (foot in ('right', 'left', 'both')),
  add column height_cm smallint check (height_cm between 120 and 230);
grant update (birth_date, tag, foot, height_cm) on public.profiles to authenticated;

create or replace view public.members_view with (security_invoker = true) as
select m.id, m.league_id, m.user_id, m.role, m.status, m.joined_at,
  m.user_id is null as is_guest,
  coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.full_name), ''), m.guest_name, 'Giocatore') as name,
  p.full_name, p.avatar_path, p.jersey_number, p.secondary_role, p.bio,
  coalesce(p.primary_role, m.guest_role, 'JOL') as primary_role,
  p.birth_date, p.tag, p.foot, p.height_cm
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- ---------------------------------------------------------------- permessi

do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int, int, text)'::regprocedure,
    'public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean, int, text)'::regprocedure,
    'public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb, boolean, text, jsonb)'::regprocedure,
    'public.save_result(uuid, int, uuid, int, int, jsonb, jsonb, text)'::regprocedure,
    'public.delete_match(uuid, boolean)'::regprocedure] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke execute on function private.free_spot(), private.versus(int), private.check_spots(jsonb) from public;
