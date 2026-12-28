-- Ricorrenze e lavori periodici piu' robusti.
-- * un errore su una sola lega non ferma piu' chiusure e promemoria di tutte le altre
-- * "cambia anche le prossime" e "ferma le ripetizioni" valgono anche per la partita successiva gia' in calendario
-- * il promemoria prima di giocare va bene anche per chi gioca di mattina

create or replace function private.generate_series_matches(p_series uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s record; d date; mid uuid; season uuid;
begin
  for s in
    select ms.*, l.timezone from public.match_series ms join public.leagues l on l.id = ms.league_id
    where ms.active and (p_series is null or ms.id = p_series)
  loop
    begin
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
    exception when others then raise warning 'ricorrenza % saltata: %', s.id, sqlerrm;
    end;
  end loop;
end $$;

create or replace function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; shift int; changes text[] := '{}';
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
    -- quella della settimana dopo puo' essere gia' in calendario: si sposta insieme, tenendo le risposte arrivate
    shift := loc::date - (m.starts_at at time zone tz)::date;
    update public.matches x set
      occurrence_date = x.occurrence_date + shift,
      starts_at = ((x.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
      duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players
      where x.series_id = m.series_id and x.id <> p_match and x.status = 'scheduled' and x.starts_at > m.starts_at and x.starts_at > now()
        and abs(shift) < 7;
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  if array_length(changes, 1) > 0 and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

create or replace function public.cancel_match(p_match uuid, p_reason text, p_stop_series boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; tz text; others int := 0;
begin
  -- annullare una partita gia' giocata cambia le statistiche di tutti: solo l'amministratore
  me := private.require_member(m.league_id, case when m.status = 'scheduled' then 'organizer' else 'admin' end::public.member_role);
  if m.status = 'cancelled' then return; end if;
  update public.matches set status = 'cancelled', status_before_cancel = m.status, cancel_reason = nullif(btrim(p_reason), '') where id = p_match;
  if p_stop_series and m.series_id is not null then
    update public.match_series set active = false where id = m.series_id;
    -- anche quelle gia' in calendario, altrimenti la settimana dopo la convocazione resterebbe aperta
    update public.matches set status = 'cancelled', status_before_cancel = status, cancel_reason = nullif(btrim(p_reason), '')
      where series_id = m.series_id and status = 'scheduled' and id <> p_match and starts_at > greatest(now(), m.starts_at);
    get diagnostics others = row_count;
  end if;
  if m.status <> 'scheduled' then perform private.refresh_after_change(p_match); end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_cancelled', jsonb_build_object('reason', p_reason, 'was', m.status));
  select timezone into tz from public.leagues where id = m.league_id;
  if m.status = 'scheduled' and m.starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_cancelled', 'Partita annullata',
      'Quella di ' || private.it_when(m.starts_at, tz) || ' non si gioca' || coalesce(': ' || nullif(btrim(p_reason), ''), '') || '.'
        || case when others > 0 then ' Annullate anche le prossime.' else '' end);
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

create or replace function private.run_jobs() returns void
language plpgsql security definer set search_path = '' as $$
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
    perform private.notify(private.in_squad(r.id), r.id, r.league_id, 'match_reminder', 'Fra poco si gioca',
      'Si gioca alle ' || to_char(r.starts_at at time zone r.timezone, 'HH24:MI') || ', ' || r.venue || '.', 'match:' || r.id || ':' || extract(epoch from r.starts_at)::bigint);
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

-- "Fuori le pagelle" sembrava dire che i voti erano usciti: arriva invece quando sono da fare.
do $$
declare f oid := 'public.save_result'::regproc;
begin
  execute replace(pg_get_functiondef(f), '''Fuori le pagelle''', '''Pagelle da fare''');
end $$;
