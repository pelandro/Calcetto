-- Partite: creazione, presenze, squadre, risultato, votazione.
-- Ogni funzione blocca la riga della partita: due modifiche insieme si mettono in fila.

create function private.lock_match(p_match uuid) returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  select * into m from public.matches where id = p_match for update;
  if m.id is null then perform private.fail('not_found', 'Partita non trovata.'); end if;
  return m;
end $$;

create function private.check_version(m public.matches, p_version int) returns void
language plpgsql as $$
begin
  if m.version <> p_version then
    perform private.fail('version_conflict', 'Qualcun altro ha appena modificato questa partita. Ho ricaricato i dati: controlla e riprova.');
  end if;
end $$;

-- ---------------------------------------------------------------- ricorrenze

-- Crea le occorrenze che cadono entro 7 giorni. Il vincolo (series_id, occurrence_date)
-- evita doppioni e fa si' che una data annullata non venga mai ricreata.
create function private.generate_series_matches(p_series uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s record; d date; mid uuid; season uuid;
begin
  for s in
    select ms.*, l.timezone from public.match_series ms join public.leagues l on l.id = ms.league_id
    where ms.active and (p_series is null or ms.id = p_series)
  loop
    select id into season from public.seasons where league_id = s.league_id and status = 'active';
    d := s.first_date;
    while d <= (now() at time zone s.timezone)::date + 7 loop
      if (d + s.local_time) at time zone s.timezone > now() then
        mid := null;
        insert into public.matches (league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes)
        values (s.league_id, season, s.id, d, (d + s.local_time) at time zone s.timezone, s.duration_min, s.venue, s.address, s.max_players, s.notes)
        on conflict (series_id, occurrence_date) do nothing returning id into mid;
        if mid is not null then
          perform private.notify(private.active_members(s.league_id), mid, s.league_id, 'match_created', 'Si gioca!',
            'Convocazione per ' || private.it_when((d + s.local_time) at time zone s.timezone, s.timezone) || ', ' || s.venue || '. Ci sei?');
          perform private.ping(s.league_id, 'matches', mid);
        end if;
      end if;
      d := d + s.interval_weeks * 7;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------- organizzazione

-- p_id lo genera il telefono: se la risposta si perde e si riprova, non nascono due partite.
create function public.create_match(
  p_id uuid, p_league uuid, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_repeat_weeks int default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league, 'organizer'); s uuid; ser uuid; tz text; loc timestamp;
begin
  if exists (select 1 from public.matches where id = p_id and league_id = p_league) then return p_id; end if;
  if p_starts_at < now() - interval '30 days' then
    perform private.fail('too_old', 'Puoi registrare partite fino a 30 giorni fa.');
  end if;
  select id into s from public.seasons where league_id = p_league and status = 'active' for share;
  select timezone into tz from public.leagues where id = p_league;
  loc := p_starts_at at time zone tz;
  if p_repeat_weeks is not null then
    insert into public.match_series (league_id, first_date, local_time, interval_weeks, duration_min, venue, address, max_players, notes)
    values (p_league, loc::date, loc::time, p_repeat_weeks, p_duration, btrim(p_venue), nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''))
    returning id into ser;
  end if;
  insert into public.matches (id, league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, created_by)
  values (p_id, p_league, s, ser, case when ser is not null then loc::date end, p_starts_at, p_duration, btrim(p_venue),
    nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), me.id);
  if p_starts_at > now() then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Si gioca!',
      'Convocazione per ' || private.it_when(p_starts_at, tz) || ', ' || btrim(p_venue) || '. Ci sei?');
  end if;
  perform private.ping(p_league, 'matches', p_id);
  return p_id;
end $$;

create function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; changes text[] := '{}';
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Puoi modificare solo una partita ancora da giocare.'); end if;
  select timezone into tz from public.leagues where id = m.league_id;
  loc := p_starts_at at time zone tz;
  if m.starts_at <> p_starts_at then changes := changes || ('ora è ' || private.it_when(p_starts_at, tz)); end if;
  if m.venue <> btrim(p_venue) or m.address is distinct from nullif(btrim(p_address), '') then changes := changes || ('si gioca a ' || btrim(p_venue)); end if;
  if m.max_players <> p_max_players then changes := changes || (p_max_players || ' posti'); end if;
  update public.matches set starts_at = p_starts_at, duration_min = p_duration, venue = btrim(p_venue),
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), '')
    where id = p_match;
  if p_whole_series and m.series_id is not null then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), '')
      where id = m.series_id;
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  if array_length(changes, 1) > 0 and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

create function public.cancel_match(p_match uuid, p_reason text, p_stop_series boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text;
begin
  -- annullare una partita gia' giocata cambia le statistiche di tutti: solo l'amministratore
  me := private.require_member(m.league_id, case when m.status = 'scheduled' then 'organizer' else 'admin' end::public.member_role);
  if m.status = 'cancelled' then return; end if;
  update public.matches set status = 'cancelled', status_before_cancel = m.status, cancel_reason = nullif(btrim(p_reason), '') where id = p_match;
  if p_stop_series and m.series_id is not null then
    update public.match_series set active = false where id = m.series_id;
  end if;
  if m.status <> 'scheduled' then perform private.refresh_after_change(p_match); end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_cancelled', jsonb_build_object('reason', p_reason, 'was', m.status));
  select timezone into tz from public.leagues where id = m.league_id;
  if m.status = 'scheduled' and m.starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_cancelled', 'Partita annullata',
      'Quella di ' || private.it_when(m.starts_at, tz) || ' non si gioca' || coalesce(': ' || nullif(btrim(p_reason), ''), '') || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

create function public.restore_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text;
begin
  me := private.require_member(m.league_id, case when m.status_before_cancel = 'scheduled' then 'organizer' else 'admin' end::public.member_role);
  if m.status <> 'cancelled' then return; end if;
  update public.matches set status = m.status_before_cancel, status_before_cancel = null, cancel_reason = null where id = p_match;
  if m.status_before_cancel <> 'scheduled' then perform private.refresh_after_change(p_match); end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_restored');
  select timezone into tz from public.leagues where id = m.league_id;
  if m.status_before_cancel = 'scheduled' and m.starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Si gioca, alla fine',
      'La partita di ' || private.it_when(m.starts_at, tz) || ' è di nuovo in programma.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- ---------------------------------------------------------------- presenze

create function private.in_squad(p_match uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(member_id), '{}') from (
    select p.member_id, row_number() over (order by p.going_since, p.member_id) n, m.max_players
    from public.match_participants p join public.matches m on m.id = p.match_id
    where p.match_id = p_match and p.response = 'going'
  ) x where n <= max_players
$$;

-- p_member nullo = rispondo per me. Un organizzatore puo' rispondere per chiunque.
create function public.respond_to_match(p_match uuid, p_response public.rsvp, p_member uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id);
  t public.league_members; old public.match_participants;
  before uuid[]; after uuid[]; promoted uuid[]; tz text; who text;
begin
  if p_member is not null and p_member <> me.id then
    me := private.require_member(m.league_id, 'organizer');
    select * into t from public.league_members where id = p_member and league_id = m.league_id;
    if t.id is null or t.status <> 'active' then perform private.fail('not_member', 'Questo giocatore non è più nella lega.'); end if;
  else
    t := me;
    if m.starts_at + make_interval(mins => m.duration_min) < now() then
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
  after := private.in_squad(p_match);

  if m.starts_at > now() then
    select timezone into tz from public.leagues where id = m.league_id;
    select array_agg(x) into promoted from unnest(after) x where x <> all (before) and x <> t.id;
    if promoted is not null then
      perform private.notify(promoted, p_match, m.league_id, 'waitlist_promoted', 'Sei dentro!',
        'Si è liberato un posto per ' || private.it_when(m.starts_at, tz) || '.');
    end if;
    if t.id = any (before) and t.id <> all (after) and m.starts_at < now() + interval '48 hours' then
      select name into who from public.members_view where id = t.id;
      perform private.notify(private.managers(m.league_id, me.id), p_match, m.league_id, 'player_dropped', who || ' ha dato forfait',
        'Per ' || private.it_when(m.starts_at, tz) || ' siete in ' || cardinality(after) || ' su ' || m.max_players || '.');
    end if;
  end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

-- ---------------------------------------------------------------- squadre

create function public.save_teams(
  p_match uuid, p_version int, p_team_a uuid[], p_team_b uuid[], p_name_a text, p_name_b text, p_roles jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; first_time boolean; squad uuid[];
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le squadre si cambiano dal risultato, una volta giocata la partita.'); end if;
  if p_team_a && p_team_b then perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.'); end if;
  squad := private.in_squad(p_match);
  if not (p_team_a || p_team_b) <@ squad then
    perform private.fail('not_going', 'Le presenze sono cambiate: qualcuno in squadra non è più tra i confermati.');
  end if;
  select not exists (select 1 from public.match_participants where match_id = p_match and team is not null) into first_time;
  update public.match_participants set
    team = case when member_id = any (p_team_a) then 'A' when member_id = any (p_team_b) then 'B' end::public.team_side,
    played_role = (p_roles ->> member_id::text)::public.player_role
    where match_id = p_match;
  update public.matches set team_a_name = btrim(p_name_a), team_b_name = btrim(p_name_b) where id = p_match;
  if cardinality(p_team_a || p_team_b) > 0 and m.starts_at > now() then
    perform private.notify(array(select x from unnest(p_team_a || p_team_b) x where x <> me.id), p_match, m.league_id, 'teams_published',
      case when first_time then 'Squadre fatte' else 'Squadre cambiate' end, 'Guarda con chi giochi.');
  end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

-- ---------------------------------------------------------------- votazione

-- Votanti: chi ha giocato, ha un account ed e' ancora nella lega.
create function private.eligible_voters(p_match uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.member_id from public.match_participants p join public.league_members l on l.id = p.member_id
  where p.match_id = p_match and p.played and l.user_id is not null and l.status = 'active'
$$;

-- Compagni ancora da votare. Vuoto = votazione completa. Se dopo l'invio viene aggiunto
-- un giocatore, a chi aveva gia' votato manca solo lui.
create function private.missing_targets(p_match uuid, p_voter uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.member_id from public.match_participants p
  where p.match_id = p_match and p.played and p.member_id <> p_voter
    and not exists (select 1 from public.votes v where v.match_id = p_match and v.voter_id = p_voter and v.target_id = p.member_id)
$$;

create function private.finalize_voting(p_match uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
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
  perform private.notify(players, p_match, m.league_id, 'results_published', 'Pagelle pubblicate',
    case when mvps is null then 'Troppi pochi voti: questa volta si va senza voto.'
      else 'MVP ' || mvps || ' con ' || replace(to_char(top, 'FM90.00'), '.', ',') || '. Guarda com''è cambiata la tua carta.' end,
    'results:' || p_match || ':' || m.version);
  perform private.ping(m.league_id, 'results', p_match);
end $$;

create function private.finalize_if_complete(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.eligible_voters(p_match))
     and not exists (select 1 from private.eligible_voters(p_match) v, lateral private.missing_targets(p_match, v)) then
    perform private.finalize_voting(p_match, null);
  end if;
end $$;

create function public.submit_ballot(p_match uuid, p_request uuid, p_votes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id); missing uuid[]; given uuid[];
begin
  -- stesso invio ritentato dopo una caduta di rete: gia' fatto
  if exists (select 1 from public.ballots where match_id = p_match and voter_id = me.id and request_id = p_request) then return; end if;
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  if me.id not in (select private.eligible_voters(p_match)) then
    perform private.fail('not_player', 'Può votare solo chi ha giocato.');
  end if;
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
  insert into public.ballots (match_id, voter_id, request_id) values (p_match, me.id, p_request)
    on conflict (match_id, voter_id) do update set request_id = excluded.request_id, submitted_at = now();
  insert into public.votes (match_id, voter_id, target_id, score)
    select p_match, me.id, (v ->> 'member_id')::uuid, (v ->> 'score')::numeric from jsonb_array_elements(p_votes) v;
  perform private.ping(m.league_id, 'voting', p_match);
  perform private.finalize_if_complete(p_match);
end $$;

-- Chi ha finito, chi manca, chi devo ancora votare io. Mai i voti.
create function public.get_voting_status(p_match uuid)
returns table (member_id uuid, can_vote boolean, done boolean, i_must_vote boolean)
language plpgsql stable security definer set search_path = '' as $$
declare m public.matches; me public.league_members;
begin
  select * into m from public.matches where id = p_match;
  me := private.require_member(m.league_id);
  return query
    select p.member_id, p.member_id in (select private.eligible_voters(p_match)),
      p.member_id in (select private.eligible_voters(p_match)) and not exists (select private.missing_targets(p_match, p.member_id)),
      m.status = 'voting' and me.id in (select private.eligible_voters(p_match)) and p.member_id in (select private.missing_targets(p_match, me.id))
    from public.match_participants p where p.match_id = p_match and p.played;
end $$;

-- Votazioni aperte che aspettano me, in tutte le mie leghe.
create function public.my_open_ballots()
returns table (match_id uuid, league_id uuid, missing int, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.league_id, (select count(*)::int from private.missing_targets(m.id, lm.id)), m.voting_closes_at
  from public.matches m
  join public.league_members lm on lm.league_id = m.league_id and lm.user_id = (select auth.uid()) and lm.status = 'active'
  join public.match_participants p on p.match_id = m.id and p.member_id = lm.id and p.played
  where m.status = 'voting' and exists (select private.missing_targets(m.id, lm.id))
$$;

create function public.close_voting(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; h int;
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.status <> 'voting' then perform private.fail('bad_state', 'La votazione non è aperta.'); end if;
  select voting_min_hours into h from public.leagues where id = m.league_id;
  if m.voting_opened_at + make_interval(hours => h) > now() then
    perform private.fail('too_early', 'Puoi chiudere la votazione solo dopo ' || h || ' ore, per lasciare a tutti il tempo di votare.');
  end if;
  perform private.finalize_voting(p_match, me.id);
end $$;

create function public.reopen_voting(p_match uuid, p_hours int) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members;
begin
  me := private.require_member(m.league_id, 'admin');
  if p_hours not between 1 and 168 then perform private.fail('bad_hours', 'Durata non valida.'); end if;
  if m.status = 'closed' then
    update public.matches set status = 'voting', voting_opened_at = now(), voting_closed_at = null,
      voting_closes_at = now() + make_interval(hours => p_hours) where id = p_match;
    delete from public.match_ratings where match_id = p_match;
    perform private.refresh_after_change(p_match);
  elsif m.status = 'voting' then
    update public.matches set voting_closes_at = now() + make_interval(hours => p_hours) where id = p_match;
  else
    perform private.fail('bad_state', 'Questa partita non ha una votazione.');
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'voting_reopened', jsonb_build_object('hours', p_hours, 'was', m.status));
  perform private.ping(m.league_id, 'voting', p_match);
end $$;

-- Annulla la scheda di un giocatore (che potra' rivotare). L'amministratore non ne vede il contenuto.
create function public.void_ballot(p_match uuid, p_voter uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members;
begin
  me := private.require_member(m.league_id, 'admin');
  if m.status <> 'voting' then perform private.fail('bad_state', 'Riapri prima la votazione.'); end if;
  if coalesce(btrim(p_reason), '') = '' then perform private.fail('no_reason', 'Scrivi il motivo: resta nel registro della lega.'); end if;
  delete from public.ballots where match_id = p_match and voter_id = p_voter;
  if not found then perform private.fail('no_ballot', 'Questo giocatore non ha ancora votato.'); end if;
  perform private.audit(m.league_id, p_match, me.id, 'ballot_voided', jsonb_build_object('member_id', p_voter, 'reason', btrim(p_reason)));
  perform private.notify(array[p_voter], p_match, m.league_id, 'voting_open', 'Rifai le pagelle',
    'La tua votazione è stata annullata: ' || btrim(p_reason) || '. Vota di nuovo.');
  perform private.ping(m.league_id, 'voting', p_match);
end $$;

-- ---------------------------------------------------------------- risultato

-- p_lineup: [{member_id, team, role}]   p_goals: [{team, scorer_id, assist_id, own_goal}]
-- Prima registrazione: apre la votazione. Dopo: correzione, con ricalcolo di tutto cio' che ne dipende.
create function public.save_result(
  p_match uuid, p_version int, p_request uuid, p_score_a int, p_score_b int, p_lineup jsonb, p_goals jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members; first_time boolean; hours int; side public.team_side; opp public.team_side;
  g jsonb; i int := 0; scorer_team public.team_side; assist_team public.team_side; old_goals jsonb;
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
  foreach side in array array['A', 'B']::public.team_side[] loop
    if not exists (select 1 from jsonb_array_elements(p_lineup) x where x ->> 'team' = side::text) then
      perform private.fail('empty_team', 'Serve almeno un giocatore per squadra.');
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(p_lineup) x where not exists (
      select 1 from public.league_members l where l.id = (x ->> 'member_id')::uuid and l.league_id = m.league_id)) then
    perform private.fail('not_member', 'Un giocatore in formazione non fa parte della lega.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) - 'id' - 'match_id' order by x.seq), '[]') into old_goals from public.goals x where x.match_id = p_match;
  delete from public.goals where match_id = p_match;

  -- chi esce dalla formazione perde schede e voti di questa partita
  delete from public.votes v where v.match_id = p_match
    and (select count(*) from jsonb_array_elements(p_lineup) x where (x ->> 'member_id')::uuid in (v.voter_id, v.target_id)) < 2;
  delete from public.ballots b where b.match_id = p_match
    and not exists (select 1 from jsonb_array_elements(p_lineup) x where (x ->> 'member_id')::uuid = b.voter_id);
  delete from public.match_ratings where match_id = p_match;
  update public.match_participants set played = false, team = null, played_role = null
    where match_id = p_match and not exists (select 1 from jsonb_array_elements(p_lineup) x where (x ->> 'member_id')::uuid = member_id);
  insert into public.match_participants (match_id, member_id, league_id, team, played_role, played)
    select p_match, l.id, m.league_id, (x ->> 'team')::public.team_side,
      coalesce((x ->> 'role')::public.player_role, pr.primary_role, l.guest_role, 'JOL'), true
    from jsonb_array_elements(p_lineup) x
    join public.league_members l on l.id = (x ->> 'member_id')::uuid
    left join public.profiles pr on pr.id = l.user_id
  on conflict (match_id, member_id) do update set team = excluded.team, played_role = excluded.played_role, played = true;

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
  update public.matches set score_a = p_score_a, score_b = p_score_b, last_request_id = p_request,
    status = case when first_time then 'voting' else m.status end,
    voting_opened_at = case when first_time then now() else voting_opened_at end,
    voting_closes_at = case when first_time then now() + make_interval(hours => hours) else voting_closes_at end
    where id = p_match;

  if first_time then
    perform private.audit(m.league_id, p_match, me.id, 'result_saved', jsonb_build_object('score', p_score_a || '-' || p_score_b));
    perform private.notify(array(select private.eligible_voters(p_match)), p_match, m.league_id, 'voting_open', 'Fuori le pagelle',
      m.team_a_name || ' ' || p_score_a || '-' || p_score_b || ' ' || m.team_b_name || '. Vota i tuoi compagni.');
    if not exists (select private.eligible_voters(p_match)) then perform private.finalize_voting(p_match, me.id); end if;
  else
    perform private.audit(m.league_id, p_match, me.id, 'result_corrected', jsonb_build_object(
      'from', m.score_a || '-' || m.score_b, 'to', p_score_a || '-' || p_score_b, 'previous_goals', old_goals));
    if m.status = 'closed' then perform private.refresh_after_change(p_match);
    else perform private.finalize_if_complete(p_match); end if;
  end if;
  perform private.ping(m.league_id, 'results', p_match);
end $$;

-- ---------------------------------------------------------------- lavori periodici

create function private.run_jobs() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform private.generate_series_matches();

  for r in select id from public.matches where status = 'voting' and voting_closes_at <= now() for update skip locked loop
    perform private.finalize_voting(r.id, null);
  end loop;

  -- entro 24 ore: chi non ha risposto o e' in forse
  for r in
    select m.*, l.timezone, (select array_agg(lm.id) from public.league_members lm
      left join public.match_participants p on p.match_id = m.id and p.member_id = lm.id
      where lm.league_id = m.league_id and lm.status = 'active' and lm.user_id is not null
        and (p.response is null or p.response = 'maybe')) as who
    from public.matches m join public.leagues l on l.id = m.league_id
    where m.status = 'scheduled' and m.starts_at between now() + interval '3 hours' and now() + interval '24 hours'
      and m.created_at < now() - interval '3 hours'
  loop
    perform private.notify(r.who, r.id, r.league_id, 'rsvp_reminder', 'Allora, ci sei?',
      'Manca la tua risposta per ' || private.it_when(r.starts_at, r.timezone) || '.', 'rsvp:' || r.id);
  end loop;

  -- entro 3 ore: chi gioca
  for r in
    select m.*, l.timezone from public.matches m join public.leagues l on l.id = m.league_id
    where m.status = 'scheduled' and m.starts_at between now() and now() + interval '3 hours'
  loop
    perform private.notify(private.in_squad(r.id), r.id, r.league_id, 'match_reminder', 'Stasera tocca a te'
      , 'Si gioca alle ' || to_char(r.starts_at at time zone r.timezone, 'HH24:MI') || ', ' || r.venue || '.', 'match:' || r.id || ':' || extract(epoch from r.starts_at)::bigint);
  end loop;

  -- due solleciti a chi non ha votato: a meta' finestra e nelle ultime 6 ore
  for r in
    select m.id, m.league_id, m.voting_closes_at,
      case when m.voting_closes_at - now() < interval '6 hours' then 'last'
           when now() > m.voting_opened_at + (m.voting_closes_at - m.voting_opened_at) / 2 then 'half' end as step,
      (select array_agg(v) from private.eligible_voters(m.id) v where exists (select private.missing_targets(m.id, v))) as who
    from public.matches m where m.status = 'voting'
  loop
    if r.step is not null then
      perform private.notify(r.who, r.id, r.league_id, 'voting_reminder',
        case r.step when 'last' then 'Ultime ore per votare' else 'Mancano i tuoi voti' end,
        'I tuoi amici aspettano le pagelle.', 'vote:' || r.step || ':' || r.id || ':' || extract(epoch from r.voting_closes_at)::bigint);
    end if;
  end loop;

  delete from public.notifications where created_at < now() - interval '90 days';
end $$;

select cron.schedule('terzo-tempo-jobs', '*/5 * * * *', 'select private.run_jobs()');
select cron.schedule('terzo-tempo-push', '30 seconds', 'select private.dispatch_push(); select private.collect_push_results()');

-- Le funzioni pubbliche servono solo a chi ha fatto l'accesso.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- e quelle interne, salvo le poche usate dalle policy, a nessuno
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' loop
    execute format('revoke execute on function %s from public', f);
  end loop;
end $$;
grant execute on function private.my_leagues(), private.my_managed_leagues(), private.my_admin_leagues(), private.my_matches(),
  private.shares_league(uuid), private.avatar_visible(text) to authenticated;
