-- Notifiche spedite direttamente ad Apple e Google dalla funzione "push", senza passare da Expo.

-- Dove chiamare la funzione e con che parola d'ordine: lo scrive il flusso "Configura Supabase".
-- Finche' la riga manca, gli avvisi restano nella campanella e non parte niente.
create table private.push_config (
  one boolean primary key default true check (one),
  url text not null,
  secret text not null
);
revoke all on private.push_config from public, anon, authenticated;

-- Gli indirizzi dati da Expo non valgono piu': ora sono quelli di Apple (cifre e lettere) e di Google (anche : - _).
delete from public.push_tokens where token like 'Expo%PushToken[%';
alter table public.push_tokens drop constraint push_tokens_token_check;
alter table public.push_tokens add constraint push_tokens_token_check check (token ~ '^[A-Za-z0-9_:-]+$' and char_length(token) between 8 and 1024);

-- Apple e Google rispondono subito: non servono piu' le ricevute da richiedere dopo.
drop table private.push_tickets;
drop table private.push_batches;
create table private.push_batches (
  request_id bigint primary key,
  -- per ogni messaggio, nello stesso ordine: a quale telefono e per quale avviso
  tokens text[] not null,
  notification_ids uuid[] not null,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
revoke all on private.push_batches from public, anon, authenticated;

create or replace function private.dispatch_push() returns void
language plpgsql security definer set search_path = '' as $$
declare batch record; req bigint; cfg private.push_config;
begin
  -- un solo giro alla volta, altrimenti due cron sovrapposti spedirebbero doppioni
  if not pg_try_advisory_xact_lock(hashtext('dispatch_push')) then return; end if;

  update public.notifications set push_state = 'skipped'
    where push_state = 'pending' and created_at < now() - interval '6 hours';
  -- token spariti nel frattempo
  update public.notifications n set push_state = 'skipped'
    where push_state = 'pending' and not exists (select 1 from public.push_tokens t where t.user_id = n.user_id);

  select * into cfg from private.push_config;
  if not found then return; end if;

  for batch in
    with msgs as (
      select n.id, t.token, t.platform, n.title, n.body, n.kind, n.match_id, n.league_id,
        (select count(*) from private.open_ballots(n.user_id)) as badge,
        (row_number() over (order by n.created_at, n.id, t.token) - 1) / 100 as chunk,
        row_number() over (order by n.created_at, n.id, t.token) as ord
      from public.notifications n join public.push_tokens t on t.user_id = n.user_id
      where n.push_state = 'pending'
    )
    select array_agg(token order by ord) as tokens, array_agg(id order by ord) as ids,
      jsonb_agg(jsonb_build_object('token', token, 'platform', platform, 'title', title, 'body', body, 'badge', badge,
        'data', jsonb_build_object('kind', kind, 'matchId', match_id, 'leagueId', league_id)) order by ord) as body
    from msgs group by chunk
  loop
    select net.http_post(url := cfg.url, body := batch.body,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
      -- la funzione puo' metterci qualche secondo a partire: scaduto il tempo si rispedirebbe tutto
      timeout_milliseconds := 25000) into req;
    insert into private.push_batches (request_id, tokens, notification_ids) values (req, batch.tokens, batch.ids);
    update public.notifications set push_state = 'sent', push_attempts = push_attempts + 1 where id = any (batch.ids);
  end loop;
end $$;

create or replace function private.collect_push_results() returns void
language plpgsql security definer set search_path = '' as $$
declare b record; res jsonb;
begin
  for b in
    select p.*, r.status_code, r.content
    from private.push_batches p left join net._http_response r on r.id = p.request_id
    where p.handled_at is null and (r.id is not null or p.created_at < now() - interval '10 minutes')
  loop
    begin res := b.content::jsonb; exception when others then res := null; end;
    if b.status_code = 200 and jsonb_typeof(res -> 'data') = 'array' then
      delete from public.push_tokens where token in (
        select b.tokens[t.i] from jsonb_array_elements(res -> 'data') with ordinality t (v, i)
        where t.v #>> '{details,error}' = 'DeviceNotRegistered');
      -- un avviso si ritenta solo se nessuno dei suoi telefoni l'ha ricevuto
      update public.notifications n set push_state = case when x.again and n.push_attempts < 3 then 'pending' else 'failed' end
        from (
          select b.notification_ids[t.i] as id, bool_or(t.v #>> '{details,error}' = 'Retry') as again
          from jsonb_array_elements(res -> 'data') with ordinality t (v, i)
          group by 1 having not bool_or(t.v ->> 'status' = 'ok')
        ) x
        where n.id = x.id;
    elsif b.status_code is null or b.status_code >= 429 then
      update public.notifications set push_state = case when push_attempts < 3 then 'pending' else 'failed' end
        where id = any (b.notification_ids);
    else
      update public.notifications set push_state = 'failed' where id = any (b.notification_ids);
    end if;
    update private.push_batches set handled_at = now() where request_id = b.request_id;
  end loop;
  delete from private.push_batches where created_at < now() - interval '3 days';
end $$;
