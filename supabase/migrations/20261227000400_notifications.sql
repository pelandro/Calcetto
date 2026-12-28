-- Notifiche: casella nell'app + push tramite Expo, spedite dal database con pg_net.

create function private.it_when(p_at timestamptz, p_tz text) returns text
language sql stable set search_path = '' as $$
  select (array['domenica','lunedì','martedì','mercoledì','giovedì','venerdì','sabato'])[extract(dow from t)::int + 1]
    || ' ' || extract(day from t)::int || ' '
    || (array['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'])[extract(month from t)::int]
    || ' alle ' || to_char(t, 'HH24:MI')
  from (select p_at at time zone p_tz as t) x
$$;

create function private.push_allowed(p_user uuid, p_kind public.notification_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'match_created' then match_new
    when p_kind in ('match_updated', 'match_cancelled', 'waitlist_promoted', 'player_dropped', 'teams_published') then match_changes
    when p_kind in ('rsvp_reminder', 'match_reminder') then reminders
    when p_kind in ('voting_open', 'voting_reminder') then voting
    else results end
  from public.notification_prefs where user_id = p_user
$$;

-- p_members: tesserati destinatari (gli ospiti senza account vengono ignorati).
create function private.notify(
  p_members uuid[], p_match uuid, p_league uuid, p_kind public.notification_kind,
  p_title text, p_body text, p_dedupe text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  for u in
    insert into public.notifications (user_id, league_id, match_id, kind, title, body, dedupe_key, push_state)
    select m.user_id, p_league, p_match, p_kind, p_title, p_body, p_dedupe,
      case when private.push_allowed(m.user_id, p_kind)
        and exists (select 1 from public.push_tokens t where t.user_id = m.user_id) then 'pending' else 'skipped' end
    from public.league_members m
    where m.id = any (p_members) and m.user_id is not null and m.status = 'active'
    on conflict (user_id, dedupe_key) do nothing
    returning user_id
  loop
    perform realtime.send('{}'::jsonb, 'notification', 'user:' || u, true);
  end loop;
end $$;

create function private.active_members(p_league uuid, p_except uuid default null) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.league_members
  where league_id = p_league and status = 'active' and user_id is not null and id is distinct from p_except
$$;

create function private.managers(p_league uuid, p_except uuid default null) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.league_members
  where league_id = p_league and status = 'active' and role in ('admin', 'organizer') and id is distinct from p_except
$$;

create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('not_authenticated', 'Accedi per continuare.'); end if;
  -- lo stesso telefono puo' passare a un altro account: il token segue l'ultimo accesso
  insert into public.push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid())
$$;

-- ---------------------------------------------------------------- spedizione

create function private.dispatch_push() returns void
language plpgsql security definer set search_path = '' as $$
declare batch record; req bigint; due record;
begin
  -- un solo giro alla volta, altrimenti due cron sovrapposti spedirebbero doppioni
  if not pg_try_advisory_xact_lock(hashtext('dispatch_push')) then return; end if;

  update public.notifications set push_state = 'skipped'
    where push_state = 'pending' and created_at < now() - interval '6 hours';

  for batch in
    with msgs as (
      select n.id, t.token, n.title, n.body, n.kind, n.match_id, n.league_id,
        (row_number() over (order by n.created_at, n.id, t.token) - 1) / 100 as chunk,
        row_number() over (order by n.created_at, n.id, t.token) as ord
      from public.notifications n join public.push_tokens t on t.user_id = n.user_id
      where n.push_state = 'pending'
    )
    select array_agg(token order by ord) as tokens, array_agg(distinct id) as ids,
      jsonb_agg(jsonb_build_object('to', token, 'title', title, 'body', body, 'sound', 'default',
        'channelId', 'default', 'priority', 'high',
        'data', jsonb_build_object('kind', kind, 'matchId', match_id, 'leagueId', league_id)) order by ord) as body
    from msgs group by chunk
  loop
    select net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := batch.body,
      headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb) into req;
    insert into private.push_batches (request_id, kind, tokens, notification_ids) values (req, 'send', batch.tokens, batch.ids);
    update public.notifications set push_state = 'sent', push_attempts = push_attempts + 1 where id = any (batch.ids);
  end loop;
  -- token spariti nel frattempo
  update public.notifications n set push_state = 'skipped'
    where push_state = 'pending' and not exists (select 1 from public.push_tokens t where t.user_id = n.user_id);

  -- ricevute: Expo le rende disponibili dopo circa un quarto d'ora
  select array_agg(ticket_id) as ids, jsonb_object_agg(ticket_id, token) as map into due
    from (select * from private.push_tickets where created_at < now() - interval '15 minutes' limit 300) x;
  if due.ids is not null then
    select net.http_post(url := 'https://exp.host/--/api/v2/push/getReceipts', body := jsonb_build_object('ids', due.ids),
      headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb) into req;
    insert into private.push_batches (request_id, kind, tickets) values (req, 'receipts', due.map);
    delete from private.push_tickets where ticket_id = any (due.ids);
  end if;
end $$;

create function private.collect_push_results() returns void
language plpgsql security definer set search_path = '' as $$
declare b record; res jsonb;
begin
  for b in
    select p.*, r.status_code, r.content, r.id is not null as answered
    from private.push_batches p left join net._http_response r on r.id = p.request_id
    where p.handled_at is null and (r.id is not null or p.created_at < now() - interval '10 minutes')
  loop
    begin res := b.content::jsonb; exception when others then res := null; end;
    if b.kind = 'send' then
      if b.status_code = 200 and jsonb_typeof(res -> 'data') = 'array' then
        insert into private.push_tickets (ticket_id, token)
          select t.v ->> 'id', b.tokens[t.i] from jsonb_array_elements(res -> 'data') with ordinality t (v, i)
          where t.v ->> 'status' = 'ok' on conflict do nothing;
        delete from public.push_tokens where token in (
          select b.tokens[t.i] from jsonb_array_elements(res -> 'data') with ordinality t (v, i)
          where t.v #>> '{details,error}' = 'DeviceNotRegistered');
      elsif b.status_code is null or b.status_code >= 429 then
        update public.notifications set push_state = case when push_attempts < 3 then 'pending' else 'failed' end
          where id = any (b.notification_ids);
      else
        update public.notifications set push_state = 'failed' where id = any (b.notification_ids);
      end if;
    elsif b.status_code = 200 and jsonb_typeof(res -> 'data') = 'object' then
      delete from public.push_tokens where token in (
        select b.tickets ->> e.key from jsonb_each(res -> 'data') e
        where e.value #>> '{details,error}' = 'DeviceNotRegistered');
    end if;
    update private.push_batches set handled_at = now() where request_id = b.request_id;
  end loop;
  delete from private.push_batches where created_at < now() - interval '3 days';
end $$;
