-- Correzioni e aggiunte dopo la revisione dell'app:
--  * un sondaggio sulla data non diventa mai una partita "finita";
--  * una serie spostata di una settimana o piu' si sposta tutta, senza doppioni;
--  * il registro non perde righe quando si elimina una partita;
--  * chi se n'e' andato rientra solo con il codice invito;
--  * chi amministra legge sempre i voti: la riservatezza la decide la lega, non il telefono;
--  * le pagelle non sono un obbligo: si puo' dire "stavolta non voto", e se nessuno vota non si disturba nessuno;
--  * le pagelle possono uscire a un'ora fissa;
--  * chi organizza vede chi conferma e poi non viene;
--  * i dati per il racconto della partita e per le rivalita'.

-- ------------------------------------------------------------------ lega

alter table public.leagues add column reveal_hour smallint check (reveal_hour between 0 and 23);
grant update (reveal_hour) on public.leagues to authenticated;
-- la bandierina al voto piu' basso la sceglie il gruppo: nelle leghe nuove parte spenta
alter table public.leagues alter column porcobaleno set default false;

create function private.next_reveal(p_from timestamptz, p_tz text, p_hour int) returns timestamptz
language sql stable set search_path = '' as $$
  select case when t >= p_from then t else ((t at time zone p_tz) + interval '1 day') at time zone p_tz end
  from (select ((p_from at time zone p_tz)::date + make_time(p_hour, 0, 0)) at time zone p_tz as t) x
$$;
revoke execute on function private.next_reveal(timestamptz, text, int) from public, anon, authenticated;

-- ------------------------------------------------------------------ sondaggio sulla data

CREATE OR REPLACE FUNCTION public.save_result(p_match uuid, p_version integer, p_request uuid, p_score_a integer, p_score_b integer, p_lineup jsonb, p_goals jsonb, p_formation text DEFAULT NULL::text, p_formation_b text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members; first_time boolean; hours int; side public.team_side; opp public.team_side;
  closes timestamptz; tz text; reveal int; g jsonb; i int := 0; scorer_team public.team_side; assist_team public.team_side; old_goals jsonb; was uuid[]; now_in uuid[];
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.last_request_id = p_request then return; end if;
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata.'); end if;
  -- finche' la data e' ai voti non si sa quando si e' giocato
  if m.date_options is not null then perform private.fail('date_open', 'Prima scegli la data della partita, poi inserisci il risultato.'); end if;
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

  -- assist senza marcatore: chi manda il campo decide; le app di prima non lo conoscono, e restano finche' ci stanno
  if exists (select 1 from jsonb_array_elements(p_lineup) x where x ? 'extra_assists') then
    update public.match_participants p set extra_assists = coalesce((x ->> 'extra_assists')::smallint, 0)
      from jsonb_array_elements(p_lineup) x where p.match_id = p_match and p.member_id = (x ->> 'member_id')::uuid;
    if private.extra_assists_over(p_match, p_score_a, p_score_b) <> '{}' then
      perform private.fail('too_many_assists', 'Ci sono più assist che gol.');
    end if;
  else
    update public.match_participants set extra_assists = 0
      where match_id = p_match and team = any (private.extra_assists_over(p_match, p_score_a, p_score_b));
  end if;

  select voting_hours, timezone, reveal_hour into hours, tz, reveal from public.leagues where id = m.league_id;
  closes := now() + make_interval(hours => hours);
  -- con l'ora fissa anche la scadenza cade a quell'ora
  if reveal is not null then closes := private.next_reveal(closes, tz, reveal); end if;
  update public.matches set score_a = p_score_a, score_b = p_score_b, last_request_id = p_request, formation = coalesce(p_formation, formation),
    formation_b = case when m.internal then coalesce(p_formation_b, formation_b) end,
    status = case when first_time then 'voting' else m.status end,
    voting_opened_at = case when first_time then now() else voting_opened_at end,
    voting_closes_at = case when first_time then closes else voting_closes_at end
    where id = p_match;

  if first_time then
    perform private.audit(m.league_id, p_match, me.id, 'result_saved', jsonb_build_object('score', p_score_a || '-' || p_score_b));
    perform private.notify(array(select private.eligible_voters(p_match)), p_match, m.league_id, 'voting_open', 'Pagelle da fare',
      m.team_a_name || ' ' || p_score_a || '-' || p_score_b || ' ' || m.team_b_name || '. Vota i tuoi compagni entro '
        || private.it_when(closes, tz) || '.');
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
end $function$
;

CREATE OR REPLACE FUNCTION public.close_season(p_season uuid, p_new_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.seasons; me public.league_members; n uuid; pending timestamptz;
begin
  select * into s from public.seasons where id = p_season for update;
  me := private.require_member(s.league_id, 'vice');
  if s.status = 'archived' then perform private.fail('already_closed', 'Questa stagione è già archiviata.'); end if;
  if exists (select 1 from public.matches where season_id = p_season and status = 'voting') then
    perform private.fail('voting_open', 'C''è una votazione ancora aperta. Chiudila prima di archiviare la stagione.');
  end if;
  -- senza questo controllo finirebbe in silenzio nella stagione nuova
  select min(starts_at) into pending from public.matches where season_id = p_season and status = 'scheduled' and date_options is null and starts_at <= now();
  if pending is not null then
    perform private.fail('result_missing', 'La partita di ' || private.it_when(pending, (select timezone from public.leagues where id = s.league_id))
      || ' non ha ancora un risultato. Registralo, o annulla la partita, poi archivia la stagione.');
  end if;
  update public.seasons set status = 'archived', ended_at = now() where id = p_season;
  perform private.store_awards(p_season);
  insert into public.seasons (league_id, name) values (s.league_id, btrim(p_new_name)) returning id into n;
  update public.matches set season_id = n where season_id = p_season and status = 'scheduled';
  -- l'Overall di partenza della stagione nuova si vede subito, prima ancora di giocare
  perform private.recompute_overalls(s.league_id);
  perform private.audit(s.league_id, null, me.id, 'season_closed', jsonb_build_object('season', s.name, 'new_season', btrim(p_new_name)));
  perform private.notify(private.active_members(s.league_id, me.id), null, s.league_id, 'season_closed',
    'Stagione conclusa', s.name || ' è in archivio: guarda i premi. Ora si gioca per ' || btrim(p_new_name) || ': l''Overall riparte in base a com''è andata.');
  perform private.ping(s.league_id, 'season');
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.choose_date(p_match uuid, p_starts_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text;
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.status <> 'scheduled' or m.date_options is null then perform private.fail('bad_state', 'La data è già stata decisa.'); end if;
  if p_starts_at is null or not p_starts_at = any (m.date_options) then perform private.fail('bad_date', 'Scegli una delle date proposte.'); end if;
  -- anche una data passata: si e' giocato e nessuno aveva chiuso il sondaggio
  perform private.check_date(p_starts_at);
  update public.matches set starts_at = p_starts_at, date_options = null where id = p_match;
  delete from public.date_votes where match_id = p_match;
  select timezone into tz from public.leagues where id = m.league_id;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', jsonb_build_array('ora è ' || private.it_when(p_starts_at, tz))));
  if p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Data decisa',
      'Si gioca ' || private.it_when(p_starts_at, tz) || ', ' || m.venue || '. Ci sei?');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $function$
;

CREATE OR REPLACE FUNCTION public.respond_to_match(p_match uuid, p_response rsvp, p_member uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id);
  t public.league_members; old public.match_participants; before uuid[];
begin
  if p_member is not null and p_member <> me.id then
    me := private.require_member(m.league_id, 'organizer');
    select * into t from public.league_members where id = p_member and league_id = m.league_id;
    if t.id is null or t.status <> 'active' then perform private.fail('not_member', 'Questo giocatore non è più nella lega.'); end if;
  else
    t := me;
    if m.date_options is null and m.starts_at + make_interval(mins => m.duration_min) < now() then
      perform private.fail('too_late', 'La partita è già finita: le presenze le sistema chi inserisce il risultato.');
    end if;
  end if;
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le risposte per questa partita sono chiuse.'); end if;

  select * into old from public.match_participants where match_id = p_match and member_id = t.id;
  if old.response is not distinct from p_response and old.response is not null then return; end if;
  before := private.in_squad(p_match);
  insert into public.match_participants (match_id, member_id, league_id, response, going_since, responded_at)
  values (p_match, t.id, m.league_id, p_response, case when p_response = 'going' then clock_timestamp() end, now())
  on conflict (match_id, member_id) do update set
    response = excluded.response, going_since = excluded.going_since, responded_at = excluded.responded_at,
    team = case when excluded.response = 'going' then match_participants.team end;
  perform private.squad_changed(p_match, before, t.id, (select name from public.members_view where id = t.id), me.id);
  perform private.ping(m.league_id, 'roster', p_match);
end $function$
;

-- ------------------------------------------------------------------ serie

CREATE OR REPLACE FUNCTION public.update_match(p_match uuid, p_version integer, p_starts_at timestamp with time zone, p_duration integer, p_venue text, p_address text, p_max_players integer, p_notes text, p_whole_series boolean DEFAULT false, p_fee_cents integer DEFAULT NULL::integer, p_opponent text DEFAULT NULL::text, p_internal boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    for x in select id, max_players, internal from public.matches where series_id = m.series_id and id <> p_match and status = 'scheduled'
      and starts_at > m.starts_at and starts_at > now()
      -- si sposta tutta la serie, partendo dal fondo se va avanti: due non capitano mai sullo stesso giorno
      order by case when shift > 0 then -extract(epoch from starts_at) else extract(epoch from starts_at) end for update
    loop
      before := private.in_squad(x.id);
      update public.matches y set
        occurrence_date = y.occurrence_date + shift,
        starts_at = ((y.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
        duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents,
        notes = nullif(btrim(p_notes), ''), internal = inside,
        -- come sulla partita che si sta modificando: con un altro numero di giocatori la formazione si rifa'
        formation = case when ceil(y.max_players / 2.0) = ceil(p_max_players / 2.0) then y.formation end,
        formation_b = case when ceil(y.max_players / 2.0) = ceil(p_max_players / 2.0) and inside then y.formation_b end,
        team_a_name = case when inside = y.internal then y.team_a_name when inside then 'Chiari' else 'Noi' end,
        team_b_name = case when inside = y.internal then y.team_b_name when inside then 'Scuri' else 'Avversari' end
        where y.id = x.id;
      if ceil(x.max_players / 2.0) <> ceil(p_max_players / 2.0) then
        update public.match_participants set spot = null where match_id = x.id and spot is not null;
      elsif x.internal and not inside then
        update public.match_participants set spot = null where match_id = x.id and team = 'B' and spot is not null;
      end if;
      perform private.squad_changed(x.id, before, null, null, me.id);
    end loop;
  end if;
  -- salvare senza cambiare nulla non scrive nel registro
  if cardinality(changes) > 0 or m.duration_min <> p_duration or m.notes is distinct from nullif(btrim(p_notes), '') then
    perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  end if;
  if array_length(changes, 1) > 0 and m.status = 'scheduled' and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $function$
;

-- ------------------------------------------------------------------ registro

alter table public.audit_log drop constraint audit_log_match_id_fkey;
alter table public.audit_log add constraint audit_log_match_id_fkey foreign key (match_id) references public.matches (id) on delete set null;

CREATE OR REPLACE FUNCTION public.delete_match(p_match uuid, p_stop_series boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- le righe del registro restano: si annotano di che partita parlavano
  update public.audit_log set details = details || jsonb_build_object('match', private.it_when(m.starts_at, tz)) where match_id = p_match;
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
end $function$
;

-- ------------------------------------------------------------------ rientro nella lega

CREATE OR REPLACE FUNCTION public.set_member_active(p_member uuid, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'vice');
  if t.id = me.id then perform private.fail('self', 'Per uscire usa «Lascia la lega».'); end if;
  -- un vice non puo' mandare via chi gli ha dato il ruolo, ne' un altro vice
  if me.role = 'vice' and t.role <= 'vice' then perform private.fail('not_allowed', 'Solo un admin può rimuovere un admin o un vice.'); end if;
  if p_active and t.status = 'left' then
    perform private.fail('left_by_choice', 'Se n''è andato di sua volontà: per rientrare usa il codice invito.');
  end if;
  if p_active then
    update public.league_members set status = 'active', ended_at = null where id = p_member;
  else
    perform private.drop_from_upcoming(p_member, (select name from public.members_view where id = p_member), me.id);
    update public.league_members set status = 'removed', role = 'member', ended_at = now() where id = p_member;
    perform private.release_votings(p_member);
    delete from public.guest_claims where member_id = p_member;
  end if;
  perform private.audit(t.league_id, null, me.id, case when p_active then 'member_restored' else 'member_removed' end,
    jsonb_build_object('member_id', p_member));
  perform private.ping(t.league_id, 'members');
end $function$
;

-- ------------------------------------------------------------------ pagelle senza obbligo

create table private.vote_skips (
  match_id uuid not null references public.matches (id) on delete cascade,
  voter_id uuid not null references public.league_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match_id, voter_id)
);
create index on private.vote_skips (voter_id);
alter table private.vote_skips enable row level security;
revoke all on private.vote_skips from public, anon, authenticated;

-- chi passa non ha piu' niente da votare: non blocca la chiusura e non riceve promemoria
create or replace function private.missing_targets(p_match uuid, p_voter uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.member_id from public.match_participants p
  where p.match_id = p_match and p.played and p.member_id <> p_voter
    and not exists (select 1 from private.vote_skips s where s.match_id = p_match and s.voter_id = p_voter)
    and not exists (select 1 from public.votes v where v.match_id = p_match and v.voter_id = p_voter and v.target_id = p.member_id)
$$;

create function public.skip_vote(p_match uuid, p_skip boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id);
begin
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  if me.id not in (select private.eligible_voters(p_match)) then perform private.fail('not_player', 'Può votare solo chi ha giocato.'); end if;
  if not p_skip then
    delete from private.vote_skips where match_id = p_match and voter_id = me.id;
  else
    if exists (select 1 from public.ballots where match_id = p_match and voter_id = me.id) then
      perform private.fail('already_voted', 'Hai già votato questa partita.');
    end if;
    insert into private.vote_skips (match_id, voter_id) values (p_match, me.id) on conflict do nothing;
  end if;
  perform private.ping(m.league_id, 'ballot', p_match);
  if p_skip then perform private.finalize_if_complete(p_match); end if;
end $$;
revoke execute on function public.skip_vote(uuid, boolean) from public, anon;
grant execute on function public.skip_vote(uuid, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.submit_ballot(p_match uuid, p_request uuid, p_votes jsonb, p_visibility vote_visibility DEFAULT 'secret'::vote_visibility, p_replace boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id); missing uuid[]; given uuid[];
begin
  -- stesso invio ritentato dopo una caduta di rete: gia' fatto
  if exists (select 1 from public.ballots where match_id = p_match and voter_id = me.id and request_id = p_request) then return; end if;
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  if me.id not in (select private.eligible_voters(p_match)) then
    perform private.fail('not_player', 'Può votare solo chi ha giocato.');
  end if;
  -- chi ci ripensa dopo aver passato torna a votare
  delete from private.vote_skips where match_id = p_match and voter_id = me.id;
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
  -- mai piu' aperta della partita, ne' di quanto promesso con una scheda precedente. Chi amministra legge sempre:
  -- solo le partite votate prima di questa regola restano segrete, qualunque cosa chieda il telefono
  insert into public.ballots (match_id, voter_id, request_id, visibility) values (p_match, me.id, p_request, least(greatest(p_visibility, 'admins'), m.vote_visibility))
    on conflict (match_id, voter_id) do update set request_id = excluded.request_id, submitted_at = now(),
      visibility = least(ballots.visibility, excluded.visibility);
  insert into public.votes (match_id, voter_id, target_id, score)
    select p_match, me.id, (v ->> 'member_id')::uuid, (v ->> 'score')::numeric from jsonb_array_elements(p_votes) v;
  perform private.ping(m.league_id, 'ballot', p_match);
  perform private.finalize_if_complete(p_match);
end $function$
;

drop function public.get_voting_status(uuid);
CREATE OR REPLACE FUNCTION public.get_voting_status(p_match uuid)
 RETURNS TABLE(member_id uuid, can_vote boolean, done boolean, i_must_vote boolean, skipped boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.matches; me public.league_members;
begin
  select * into m from public.matches where id = p_match;
  me := private.require_member(m.league_id);
  return query
    select p.member_id, p.member_id in (select private.eligible_voters(p_match)),
      p.member_id in (select private.eligible_voters(p_match)) and not exists (select private.missing_targets(p_match, p.member_id)),
      m.status = 'voting' and me.id in (select private.eligible_voters(p_match)) and p.member_id in (select private.missing_targets(p_match, me.id)),
      exists (select 1 from private.vote_skips s where s.match_id = p_match and s.voter_id = p.member_id)
    from public.match_participants p where p.match_id = p_match and p.played;
end $function$
;
revoke execute on function public.get_voting_status(uuid) from public, anon;
grant execute on function public.get_voting_status(uuid) to authenticated;

CREATE OR REPLACE FUNCTION private.finalize_voting(p_match uuid, p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.matches; mvps text; top numeric; players uuid[];
begin
  update public.matches set status = 'closed', voting_closed_at = now() where id = p_match and status = 'voting' returning * into m;
  if m.id is null then return; end if;
  perform private.refresh_after_change(p_match);
  select string_agg(v.name, ' e ' order by v.name), max(r.rating) into mvps, top
    from public.match_ratings r join public.members_view v on v.id = r.member_id where r.match_id = p_match and r.is_mvp;
  select array_agg(member_id) into players from public.match_participants where match_id = p_match and played;
  perform private.audit(m.league_id, p_match, p_actor, 'voting_closed',
    jsonb_build_object('ballots', (select count(*) from public.ballots where match_id = p_match)));
  -- se non ha votato nessuno non c'e' niente da annunciare
  if exists (select 1 from public.ballots where match_id = p_match) then
    perform private.notify(players, p_match, m.league_id, 'results_published', case when mvps is null then 'Niente pagelle stavolta' else 'Pagelle pubblicate' end,
      case when mvps is null then 'Troppi pochi voti: questa volta si va senza voto.'
        else 'MVP ' || mvps || ' con ' || replace(to_char(top, 'FM90.00'), '.', ',') || '. Guarda com''è cambiata la tua carta.' end,
      'results:' || p_match || ':' || m.version);
  end if;
  perform private.ping(m.league_id, 'results', p_match);
end $function$
;

create or replace function private.finalize_if_complete(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; l public.leagues; at timestamptz;
begin
  if not exists (select 1 from private.eligible_voters(p_match))
     or exists (select 1 from private.eligible_voters(p_match) v, lateral private.missing_targets(p_match, v)) then
    return;
  end if;
  select * into m from public.matches where id = p_match and status = 'voting';
  if m.id is null then return; end if;
  select * into l from public.leagues where id = m.league_id;
  -- hanno finito tutti, ma le pagelle escono all'ora della lega
  if l.reveal_hour is not null and exists (select 1 from public.ballots where match_id = p_match) then
    at := private.next_reveal(now(), l.timezone, l.reveal_hour);
    if at < m.voting_closes_at then update public.matches set voting_closes_at = at where id = p_match; end if;
    if least(at, m.voting_closes_at) > now() then return; end if;
  end if;
  perform private.finalize_voting(p_match, null);
end $$;

-- ------------------------------------------------------------------ promemoria: mai di notte, e il sondaggio scaduto

CREATE OR REPLACE FUNCTION private.run_match_jobs()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record;
begin
  begin
    perform private.generate_series_matches();
  exception when others then raise warning 'ricorrenze: %', sqlerrm;
  end;

  for r in select id from public.matches where status = 'voting' and voting_closes_at <= now() for update skip locked loop
    begin
      perform private.finalize_voting(r.id, null);
    exception when others then raise warning 'votazione % non chiusa: %', r.id, sqlerrm;
    end;
  end loop;

  -- entro 24 ore: chi non ha risposto o e' in forse
  for r in
    select m.*, l.timezone, (select array_agg(lm.id) from public.league_members lm
      left join public.match_participants p on p.match_id = m.id and p.member_id = lm.id
      where lm.league_id = m.league_id and lm.status = 'active' and lm.user_id is not null
        and (p.response is null or p.response = 'maybe')) as who
    from public.matches m join public.leagues l on l.id = m.league_id
    where m.date_options is null and m.status = 'scheduled' and m.starts_at between now() + interval '3 hours' and now() + interval '24 hours'
      and (now() at time zone l.timezone)::time >= '09:00' and (now() at time zone l.timezone)::time < '22:00'
      and m.created_at < now() - interval '3 hours'
  loop
    perform private.notify(r.who, r.id, r.league_id, 'rsvp_reminder', 'Allora, ci sei?',
      'Manca la tua risposta per ' || private.it_when(r.starts_at, r.timezone) || '.', 'rsvp:' || r.id);
  end loop;

  -- entro 3 ore: chi gioca
  for r in
    select m.*, l.timezone from public.matches m join public.leagues l on l.id = m.league_id
    where m.date_options is null and m.status = 'scheduled' and m.starts_at between now() and now() + interval '3 hours'
      and (now() at time zone l.timezone)::time >= '07:00' and (now() at time zone l.timezone)::time < '23:00'
  loop
    perform private.notify(private.in_squad(r.id), r.id, r.league_id, 'match_reminder', 'Fra poco si gioca',
      'Si gioca alle ' || to_char(r.starts_at at time zone r.timezone, 'HH24:MI') || ', ' || r.venue || '.', 'match:' || r.id || ':' || extract(epoch from r.starts_at)::bigint);
  end loop;

  -- tutte le date proposte sono passate e nessuno ha scelto: chi organizza lo sa una volta sola
  for r in
    select m.id, m.league_id, (select max(x) from unnest(m.date_options) x) as last from public.matches m
    join public.leagues l on l.id = m.league_id
    where m.status = 'scheduled' and m.date_options is not null and (select max(x) from unnest(m.date_options) x) <= now()
      and (now() at time zone l.timezone)::time >= '09:00' and (now() at time zone l.timezone)::time < '22:00'
  loop
    perform private.notify(private.managers(r.league_id), r.id, r.league_id, 'result_reminder', 'Scegli la data',
      'Il sondaggio è scaduto: scegli quando si è giocato, o proponi altre date.', 'poll:' || r.id || ':' || extract(epoch from r.last)::bigint);
  end loop;

  delete from public.notifications where created_at < now() - interval '90 days';
end $function$
;

-- ------------------------------------------------------------------ chi conferma e poi non viene

create table private.late_drops (
  match_id uuid not null references public.matches (id) on delete cascade,
  member_id uuid not null references public.league_members (id) on delete cascade,
  dropped_at timestamptz not null default now(),
  primary key (match_id, member_id)
);
create index on private.late_drops (member_id);
alter table private.late_drops enable row level security;
revoke all on private.late_drops from public, anon, authenticated;

create function private.note_late_drop() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  select * into m from public.matches where id = new.match_id;
  if m.status <> 'scheduled' or m.date_options is not null or m.starts_at <= now() then return new; end if;
  if new.response = 'going' then
    delete from private.late_drops where match_id = new.match_id and member_id = new.member_id;
  -- conta solo chi aveva il posto e lo lascia nell'ultimo giorno
  elsif old.response = 'going' and m.starts_at < now() + interval '24 hours' and new.member_id = any (private.in_squad(new.match_id)) then
    insert into private.late_drops (match_id, member_id) values (new.match_id, new.member_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function private.note_late_drop() from public, anon, authenticated;
create trigger late_drop before update of response on public.match_participants for each row
  when (old.response is distinct from new.response) execute function private.note_late_drop();

-- lo vede solo chi organizza: serve a lui, non e' una classifica
create function public.get_reliability(p_member uuid) returns table (confirmed int, missed int, late int)
language plpgsql stable security definer set search_path = '' as $$
declare l uuid;
begin
  select league_id into l from public.league_members where id = p_member;
  perform private.require_member(l, 'organizer');
  return query
    with games as (
      select p.played from public.matches m
      join public.match_participants p on p.match_id = m.id and p.member_id = p_member and p.response = 'going'
      where m.league_id = l and m.status in ('voting', 'closed') and p_member = any (private.in_squad(m.id))
    )
    select (select count(*) from games)::int, (select count(*) from games where not played)::int,
      (select count(*) from private.late_drops d join public.matches m on m.id = d.match_id
        where d.member_id = p_member and m.status <> 'cancelled')::int;
end $$;
revoke execute on function public.get_reliability(uuid) from public, anon;
grant execute on function public.get_reliability(uuid) to authenticated;

-- ------------------------------------------------------------------ le partite giocate, in un colpo solo

-- un solo valore jsonb: con centinaia di righe l'elenco non viene tagliato dal limite dell'API
create function public.get_league_games(p_league uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'starts_at', g.starts_at, 'internal', g.internal, 'score_a', g.score_a, 'score_b', g.score_b,
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.member_id, 'team', p.team,
          'goals', (select count(*) from public.goals x where x.match_id = g.id and x.scorer_id = p.member_id and not x.own_goal),
          'assists', (select count(*) from public.goals x where x.match_id = g.id and x.assist_id = p.member_id) + p.extra_assists)), '[]')
        from public.match_participants p where p.match_id = g.id and p.played)
    ) order by g.starts_at, g.id), '[]')
    from (select * from public.matches where league_id = p_league and status in ('voting', 'closed') order by starts_at desc, id desc limit 300) g
  );
end $$;
revoke execute on function public.get_league_games(uuid) from public, anon;
grant execute on function public.get_league_games(uuid) to authenticated;
