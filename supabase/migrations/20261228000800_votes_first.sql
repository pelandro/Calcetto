-- Pagelle in primo piano: avvisi che dicono quanti voti mancano ed entro quando, mai di notte, e il numero sull'icona.
-- Ospiti aggiunti per sbaglio: chi non ha mai giocato si elimina del tutto.

-- ---------------------------------------------------------------- pagelle da fare

-- Le schede che una persona deve ancora compilare, in tutte le sue leghe.
create function private.open_ballots(p_user uuid)
returns table (match_id uuid, league_id uuid, missing int, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.league_id, (select count(*)::int from private.missing_targets(m.id, lm.id)), m.voting_closes_at
  from public.matches m
  join public.league_members lm on lm.league_id = m.league_id and lm.user_id = p_user and lm.status = 'active'
  join public.match_participants p on p.match_id = m.id and p.member_id = lm.id and p.played
  where m.status = 'voting' and exists (select private.missing_targets(m.id, lm.id))
$$;
create or replace function public.my_open_ballots()
returns table (match_id uuid, league_id uuid, missing int, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from private.open_ballots((select auth.uid()))
$$;

-- Da quando si puo' dire "ultime ore": sei ore prima, o l'ultimo terzo se la votazione e' breve.
-- Di notte i telefoni non suonano: si aspetta il mattino, oppure si anticipa alla sera prima se al mattino sarebbe tardi.
create function private.last_call(p_opened timestamptz, p_closes timestamptz, p_tz text) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  t timestamptz := p_closes - least(interval '6 hours', (p_closes - p_opened) / 3);
  loc timestamp := t at time zone p_tz;
  morning timestamp;
begin
  if loc::time >= '08:00' and loc::time < '23:00' then return t; end if;
  morning := loc::date + case when loc::time >= '23:00' then 1 else 0 end + time '08:00';
  if morning at time zone p_tz <= p_closes - interval '2 hours' then return morning at time zone p_tz; end if;
  return greatest(p_opened + (p_closes - p_opened) / 3, (morning - interval '12 hours') at time zone p_tz);
end $$;

-- Due solleciti a chi non ha votato: a meta' finestra (al massimo dopo dodici ore) e nelle ultime ore.
create function private.remind_votes() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select x.*, v.voter, (select count(*) from private.missing_targets(x.id, v.voter)) as missing
    from (
      select m.id, m.league_id, m.voting_closes_at as closes, l.timezone as tz,
        case when now() >= private.last_call(m.voting_opened_at, m.voting_closes_at, l.timezone) then 'last'
             when now() >= m.voting_opened_at + least((m.voting_closes_at - m.voting_opened_at) / 2, interval '12 hours') then 'half' end as step
      from public.matches m join public.leagues l on l.id = m.league_id
      where m.status = 'voting' and (now() at time zone l.timezone)::time >= '08:00' and (now() at time zone l.timezone)::time < '23:00'
    ) x cross join lateral private.eligible_voters(x.id) as v(voter)
    where x.step is not null
  loop
    if r.missing > 0 then
      perform private.notify(array[r.voter], r.id, r.league_id, 'voting_reminder',
        case r.step when 'last' then 'Ultime ore per votare' else 'Mancano i tuoi voti' end,
        case r.missing when 1 then 'Ti manca un compagno' else 'Ti mancano ' || r.missing || ' compagni' end
          || '. Si chiude ' || private.it_when(r.closes, r.tz) || '.',
        'vote:' || r.step || ':' || r.id || ':' || extract(epoch from r.closes)::bigint);
    end if;
  end loop;
end $$;

-- Come prima, senza i solleciti di voto che ora stanno in remind_votes.
create or replace function private.run_match_jobs() returns void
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

  delete from public.notifications where created_at < now() - interval '90 days';
end $$;

create or replace function private.run_jobs() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.run_match_jobs();
  begin
    perform private.remind_votes();
  exception when others then raise warning 'promemoria pagelle: %', sqlerrm;
  end;
  begin
    perform private.remind_results();
  exception when others then raise warning 'promemoria risultati: %', sqlerrm;
  end;
  delete from public.client_errors where created_at < now() - interval '30 days';
end $$;

-- Piccoli ritocchi a funzioni lunghe: si cambia solo il pezzo che serve, e se non c'e' ci si ferma.
create function private.patch(p_function regproc, p_from text, p_to text) returns void
language plpgsql set search_path = '' as $$
declare def text := pg_get_functiondef(p_function);
begin
  if position(p_from in def) = 0 then raise exception '%: pezzo da cambiare non trovato', p_function; end if;
  execute replace(def, p_from, p_to);
end $$;

-- L'avviso che apre le pagelle dice anche entro quando.
select private.patch('public.save_result', $a$'. Vota i tuoi compagni.'$a$,
  $b$'. Vota i tuoi compagni entro ' || private.it_when(now() + make_interval(hours => hours), (select timezone from public.leagues where id = m.league_id)) || '.'$b$);

-- Riaprendo una votazione, chi non aveva fatto in tempo lo viene a sapere.
select private.patch('public.reopen_voting', $a$  perform private.audit(m.league_id, p_match, me.id, 'voting_reopened'$a$,
  $b$  if m.status = 'closed' then
    perform private.notify(array(select v from private.eligible_voters(p_match) v where exists (select private.missing_targets(p_match, v))),
      p_match, m.league_id, 'voting_open', 'Votazione riaperta',
      'Puoi ancora votare, fino a ' || private.it_when(now() + make_interval(hours => p_hours), (select timezone from public.leagues where id = m.league_id)) || '.');
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'voting_reopened'$b$);

-- Chi inserisce il risultato deve sapere che gli altri aspettano lui.
select private.patch('private.remind_results', $a$'Inserisci il risultato e si aprono le pagelle.'$a$,
  $b$'Inserisci il risultato: appena lo salvi, a tutti arrivano le pagelle da fare.'$b$);

-- Sull'icona dell'app resta il numero di pagelle da fare.
select private.patch('private.dispatch_push', 'n.kind, n.match_id, n.league_id,',
  'n.kind, n.match_id, n.league_id, (select count(*) from private.open_ballots(n.user_id)) as badge,');
select private.patch('private.dispatch_push', $a$'priority', 'high',$a$, $b$'priority', 'high', 'badge', badge,$b$);
drop function private.patch(regproc, text, text);

-- ---------------------------------------------------------------- ospiti

-- Un ospite che non ha mai giocato non lascia niente nello storico: si puo' eliminare davvero, e lo fa chi puo' crearlo.
create function public.delete_guest(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.league_members; me public.league_members;
begin
  select * into g from public.league_members where id = p_member;
  me := private.require_member(g.league_id, 'organizer');
  -- in fila con chi sta registrando un risultato in cui compare
  perform 1 from public.matches m join public.match_participants p on p.match_id = m.id
    where p.member_id = p_member order by m.id for update of m;
  select * into g from public.league_members where id = p_member for update;
  if g.id is null then return; end if;
  if g.user_id is not null or g.status = 'left' then
    perform private.fail('not_guest', 'Si possono eliminare solo gli ospiti. Chi ha un account si rimuove dalla lega.');
  end if;
  if exists (select 1 from public.match_participants where member_id = p_member and played) then
    perform private.fail('has_played', g.guest_name || ' ha già giocato: puoi solo rimuoverlo dalla lega, così lo storico resta giusto.');
  end if;
  perform private.drop_from_upcoming(p_member, g.guest_name, me.id);
  -- nel registro resta il nome, anche nelle righe scritte quando c'era ancora
  update public.audit_log set details = details || jsonb_build_object('name', g.guest_name)
    where league_id = g.league_id and details ->> 'member_id' = p_member::text;
  delete from public.league_members where id = p_member;
  perform private.audit(g.league_id, null, me.id, 'guest_deleted', jsonb_build_object('name', g.guest_name));
  perform private.ping(g.league_id, 'matches');
end $$;

create or replace view public.members_view with (security_invoker = true) as
select m.id, m.league_id, m.user_id, m.role, m.status, m.joined_at,
  m.user_id is null as is_guest,
  coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.full_name), ''), m.guest_name, 'Giocatore') as name,
  p.full_name, p.avatar_path, p.jersey_number, p.secondary_role, p.bio,
  coalesce(p.primary_role, m.guest_role, 'JOL') as primary_role,
  p.birth_date, p.tag, p.foot,
  exists (select 1 from public.match_participants x where x.member_id = m.id and x.played) as has_played
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- ---------------------------------------------------------------- permessi

revoke execute on function public.delete_guest(uuid) from public, anon;
grant execute on function public.delete_guest(uuid) to authenticated;
revoke execute on function private.open_ballots(uuid), private.last_call(timestamptz, timestamptz, text), private.remind_votes() from public;
