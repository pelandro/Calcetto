-- Funzioni di supporto, viste e Row Level Security.

create function private.fail(p_code text, p_message text) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = p_message, hint = p_code;
end $$;

create function private.my_leagues() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.league_members where user_id = (select auth.uid()) and status = 'active'
$$;

create function private.my_managed_leagues() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.league_members
  where user_id = (select auth.uid()) and status = 'active' and role in ('admin', 'organizer')
$$;

create function private.my_admin_leagues() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.league_members
  where user_id = (select auth.uid()) and status = 'active' and role = 'admin'
$$;

create function private.my_matches() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.matches where league_id in (select private.my_leagues())
$$;

create function private.shares_league(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.league_members
    where user_id = p_user and league_id in (select private.my_leagues())
  )
$$;

-- Restituisce il mio tesserato nella lega, oppure ferma tutto.
create function private.require_member(p_league uuid, p_min public.member_role default 'member')
returns public.league_members
language plpgsql stable security definer set search_path = '' as $$
declare m public.league_members;
begin
  select * into m from public.league_members
  where league_id = p_league and user_id = auth.uid() and status = 'active';
  if m.id is null then
    perform private.fail('not_member', 'Non fai parte di questa lega.');
  end if;
  -- l'enum e' ordinato dal ruolo piu' alto al piu' basso
  if m.role > p_min then
    perform private.fail('not_allowed', 'Non hai i permessi per questa operazione.');
  end if;
  return m;
end $$;

create function private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, get_byte(bytes, i) % length(alphabet) + 1, 1);
  end loop;
  return code;
end $$;

create function private.audit(p_league uuid, p_match uuid, p_actor uuid, p_action text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (league_id, match_id, actor_id, action, details)
  values (p_league, p_match, p_actor, p_action, p_details)
$$;

-- Segnale "qualcosa e' cambiato": nessun dato viaggia nel messaggio, i client ricaricano.
create function private.ping(p_league uuid, p_scope text, p_match uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('scope', p_scope, 'match_id', p_match), 'changed', 'league:' || p_league, true);
end $$;

-- ---------------------------------------------------------------- trigger

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 60));
  insert into public.notification_prefs (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.touch_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  if tg_when = 'BEFORE' then
    new.updated_at := now();
    if new.onboarded_at is null and new.primary_role is not null
       and coalesce(nullif(btrim(new.nickname), ''), nullif(btrim(new.full_name), '')) is not null then
      new.onboarded_at := now();
    end if;
    return new;
  end if;
  for l in select league_id from public.league_members where user_id = new.id and status = 'active' loop
    perform private.ping(l, 'members');
  end loop;
  return null;
end $$;
create trigger profile_before before update on public.profiles for each row execute function private.touch_profile();
create trigger profile_after after update on public.profiles for each row execute function private.touch_profile();

create function private.bump_match() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger match_version before update on public.matches for each row execute function private.bump_match();

-- Cancellazione account: lo storico resta, la persona sparisce.
create function private.detach_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record; heir uuid;
begin
  for m in select * from public.league_members where user_id = old.id loop
    if m.role = 'admin' and m.status = 'active' and not exists (
      select 1 from public.league_members
      where league_id = m.league_id and id <> m.id and role = 'admin' and status = 'active'
    ) then
      select id into heir from public.league_members
      where league_id = m.league_id and id <> m.id and user_id is not null and status = 'active'
      order by role, joined_at limit 1;
      if heir is null then
        delete from public.leagues where id = m.league_id;
        continue;
      end if;
      update public.league_members set role = 'admin' where id = heir;
    end if;
    update public.league_members
      set user_id = null, role = 'member', status = 'left', ended_at = coalesce(ended_at, now()),
          guest_name = 'Ex giocatore', guest_role = coalesce(guest_role, old.primary_role)
      where id = m.id;
    perform private.ping(m.league_id, 'members');
  end loop;
  return old;
end $$;
create trigger profile_detach before delete on public.profiles for each row execute function private.detach_profile();

-- ---------------------------------------------------------------- viste

create view public.members_view with (security_invoker = true) as
select m.id, m.league_id, m.user_id, m.role, m.status, m.joined_at,
  m.user_id is null as is_guest,
  coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.full_name), ''), m.guest_name, 'Giocatore') as name,
  p.full_name, p.avatar_path, p.jersey_number, p.secondary_role, p.bio,
  coalesce(p.primary_role, m.guest_role, 'JOL') as primary_role
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- slot = ordine di conferma. Oltre max_players si e' in lista d'attesa: nessuno stato da tenere allineato.
create view public.roster_view with (security_invoker = true) as
select p.match_id, p.member_id, p.league_id, p.response, p.responded_at, p.team, p.played_role, p.played, g.slot,
  coalesce(g.slot <= m.max_players, false) as in_squad,
  coalesce(g.slot > m.max_players, false) as waitlisted
from public.match_participants p
join public.matches m on m.id = p.match_id
left join lateral (
  select count(*)::int as slot from public.match_participants q
  where q.match_id = p.match_id and q.response = 'going'
    and (q.going_since, q.member_id) <= (p.going_since, p.member_id)
) g on p.response = 'going';

-- ---------------------------------------------------------------- RLS

do $$
declare t text;
begin
  foreach t in array array['profiles','notification_prefs','push_tokens','leagues','league_members','guest_claims',
    'seasons','match_series','matches','match_participants','goals','ballots','votes','match_ratings',
    'season_awards','audit_log','notifications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on public.members_view, public.roster_view from anon, authenticated;

-- Lettura: solo dentro le proprie leghe. Scrittura: quasi tutto passa dalle funzioni in 0300/0400.
grant select on public.profiles, public.leagues, public.league_members, public.guest_claims, public.seasons,
  public.match_series, public.matches, public.match_participants, public.goals, public.match_ratings,
  public.season_awards, public.audit_log, public.members_view, public.roster_view to authenticated;
grant select (match_id, voter_id, submitted_at) on public.ballots to authenticated;
grant select on public.notifications to authenticated;
-- public.votes: nessun permesso, di proposito.

grant update (full_name, nickname, avatar_path, jersey_number, primary_role, secondary_role, bio) on public.profiles to authenticated;
grant select on public.notification_prefs to authenticated;
grant update (match_new, match_changes, reminders, voting, results) on public.notification_prefs to authenticated;
grant update (name, ranking_min_matches, voting_hours, voting_min_hours, min_ballots) on public.leagues to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

create policy "profilo proprio o di compagni" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_league(id));
create policy "modifica il proprio profilo" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "preferenze proprie" on public.notification_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy "modifica preferenze proprie" on public.notification_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "leghe proprie" on public.leagues for select to authenticated using (id in (select private.my_leagues()));
create policy "admin modifica lega" on public.leagues for update to authenticated
  using (id in (select private.my_admin_leagues())) with check (id in (select private.my_admin_leagues()));

create policy "membri" on public.league_members for select to authenticated using (league_id in (select private.my_leagues()));
create policy "codici ospite solo admin" on public.guest_claims for select to authenticated using (league_id in (select private.my_admin_leagues()));
create policy "stagioni" on public.seasons for select to authenticated using (league_id in (select private.my_leagues()));
create policy "ricorrenze" on public.match_series for select to authenticated using (league_id in (select private.my_leagues()));
create policy "partite" on public.matches for select to authenticated using (league_id in (select private.my_leagues()));
create policy "presenze" on public.match_participants for select to authenticated using (league_id in (select private.my_leagues()));
create policy "gol" on public.goals for select to authenticated using (match_id in (select private.my_matches()));
create policy "chi ha votato" on public.ballots for select to authenticated using (match_id in (select private.my_matches()));
create policy "pagelle chiuse" on public.match_ratings for select to authenticated using (
  exists (select 1 from public.matches m where m.id = match_id and m.status = 'closed' and m.league_id in (select private.my_leagues())));
create policy "premi" on public.season_awards for select to authenticated using (
  exists (select 1 from public.seasons s where s.id = season_id and s.league_id in (select private.my_leagues())));
create policy "registro" on public.audit_log for select to authenticated using (league_id in (select private.my_leagues()));

create policy "notifiche proprie" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "segna lette" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "elimina notifiche" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- Canali realtime privati: lega (se membro) e utente (se e' il mio).
create policy "ascolta i propri canali" on realtime.messages for select to authenticated using (
  (select realtime.topic()) = 'user:' || (select auth.uid())
  or (select realtime.topic()) in (select 'league:' || l from private.my_leagues() l)
);

-- ---------------------------------------------------------------- foto profilo

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function private.avatar_visible(p_owner text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return p_owner = auth.uid()::text or private.shares_league(p_owner::uuid);
exception when invalid_text_representation then return false;
end $$;

create policy "vede foto dei compagni" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.avatar_visible((storage.foldername(name))[1]));
create policy "carica la propria foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "sostituisce la propria foto" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "elimina la propria foto" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
