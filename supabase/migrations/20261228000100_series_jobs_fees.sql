-- Ricorrenze e lavori periodici piu' robusti, quote delle partite.
-- * un errore su una sola lega non ferma piu' chiusure e promemoria di tutte le altre
-- * "cambia anche le prossime" e "ferma le ripetizioni" valgono anche per la partita successiva gia' in calendario
-- * il promemoria prima di giocare va bene anche per chi gioca di mattina
-- * ogni partita puo' avere una quota a testa; chi organizza segna chi ha pagato

-- In centesimi: con i soldi niente virgola mobile.
alter table public.matches add column fee_cents int check (fee_cents between 1 and 100000);
alter table public.match_series add column fee_cents int check (fee_cents between 1 and 100000);
alter table public.match_participants add column paid_at timestamptz;

create or replace view public.roster_view with (security_invoker = true) as
select p.match_id, p.member_id, p.league_id, p.response, p.responded_at, p.team, p.played_role, p.played, g.slot,
  coalesce(g.slot <= m.max_players, false) as in_squad,
  coalesce(g.slot > m.max_players, false) as waitlisted,
  p.paid_at
from public.match_participants p
join public.matches m on m.id = p.match_id
left join lateral (
  select count(*)::int as slot from public.match_participants q
  where q.match_id = p.match_id and q.response = 'going'
    and (q.going_since, q.member_id) <= (p.going_since, p.member_id)
) g on p.response = 'going';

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
          insert into public.matches (league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, fee_cents)
          values (s.league_id, season, s.id, d, (d + s.local_time) at time zone s.timezone, s.duration_min, s.venue, s.address, s.max_players, s.notes, s.fee_cents)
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

drop function public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int);
create function public.create_match(
  p_id uuid, p_league uuid, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_repeat_weeks int default null, p_fee_cents int default null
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
    insert into public.match_series (league_id, first_date, local_time, interval_weeks, duration_min, venue, address, max_players, notes, fee_cents)
    values (p_league, loc::date, loc::time, p_repeat_weeks, p_duration, btrim(p_venue), nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents)
    returning id into ser;
  end if;
  insert into public.matches (id, league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, fee_cents, created_by)
  values (p_id, p_league, s, ser, case when ser is not null then loc::date end, p_starts_at, p_duration, btrim(p_venue),
    nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents, me.id);
  if p_starts_at > now() then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Si gioca!',
      'Convocazione per ' || private.it_when(p_starts_at, tz) || ', ' || btrim(p_venue) || '. Ci sei?');
  end if;
  perform private.ping(p_league, 'matches', p_id);
  return p_id;
end $$;

drop function public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean);
create function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false, p_fee_cents int default null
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
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents
    where id = p_match;
  if p_whole_series and m.series_id is not null then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents
      where id = m.series_id;
    -- quella della settimana dopo puo' essere gia' in calendario: si sposta insieme, tenendo le risposte arrivate
    shift := loc::date - (m.starts_at at time zone tz)::date;
    update public.matches x set
      occurrence_date = x.occurrence_date + shift,
      starts_at = ((x.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
      duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents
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

-- ---------------------------------------------------------------- quote

-- La quota si puo' decidere o correggere anche a partita giocata: il conto del campo spesso arriva alla fine.
create function public.set_match_fee(p_match uuid, p_fee_cents int) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match);
begin
  perform private.require_member(m.league_id, 'organizer');
  update public.matches set fee_cents = p_fee_cents where id = p_match and fee_cents is distinct from p_fee_cents;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

create function public.set_paid(p_match uuid, p_members uuid[], p_paid boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  select league_id into l from public.matches where id = p_match;
  perform private.require_member(l, 'organizer');
  update public.match_participants set paid_at = case when p_paid then coalesce(paid_at, now()) end
    where match_id = p_match and member_id = any (p_members);
  perform private.ping(l, 'matches', p_match);
end $$;

-- Chi deve ancora pagare, sommando le partite giocate. Lo vede tutta la lega, come al campo.
create function public.get_debts(p_league uuid) returns table (member_id uuid, matches int, cents int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return query
    select p.member_id, count(*)::int, sum(m.fee_cents)::int
    from public.match_participants p join public.matches m on m.id = p.match_id
    where m.league_id = p_league and m.status in ('voting', 'closed') and m.fee_cents is not null and p.played and p.paid_at is null
    group by p.member_id
    order by 3 desc, 1;
end $$;

create function public.settle_debts(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  select league_id into l from public.league_members where id = p_member;
  perform private.require_member(l, 'organizer');
  update public.match_participants p set paid_at = now()
    from public.matches m
    where m.id = p.match_id and p.member_id = p_member and p.played and p.paid_at is null
      and m.status in ('voting', 'closed') and m.fee_cents is not null;
  perform private.ping(l, 'matches');
end $$;

-- ---------------------------------------------------------------- permessi

do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.create_match(uuid, uuid, timestamptz, int, text, text, int, text, int, int)'::regprocedure,
    'public.update_match(uuid, int, timestamptz, int, text, text, int, text, boolean, int)'::regprocedure,
    'public.set_match_fee(uuid, int)'::regprocedure, 'public.set_paid(uuid, uuid[], boolean)'::regprocedure,
    'public.get_debts(uuid)'::regprocedure, 'public.settle_debts(uuid)'::regprocedure] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Queste non toccano tabelle, ma un percorso fisso toglie ogni dubbio su quali funzioni richiamano.
alter function private.fail(text, text) set search_path = '';
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname in ('normalize_code', 'to_overall', 'check_version') loop
    execute format('alter function %s set search_path = %L', f, '');
  end loop;
end $$;
