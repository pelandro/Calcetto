-- Il numero di maglia, e gli assist che non hanno un gol segnato sul tabellino.
--  * il numero e' della squadra: fra chi e' in rosa non ce ne sono due uguali;
--  * l'assist senza marcatore serve a chi gioca con gli avversari (i loro gol non hanno un nome)
--    o quando nessuno si ricorda chi ha segnato: conta nelle statistiche e nell'Overall come gli altri.
-- Le versioni gia' installate dell'app continuano a funzionare: non conoscono i campi nuovi e non li cancellano.

-- ---------------------------------------------------------------- numero di maglia

alter table public.league_members add column shirt_number smallint check (shirt_number between 0 and 99);
create unique index league_members_shirt on public.league_members (league_id, shirt_number) where status = 'active';

-- Chi aveva gia' scritto un numero nel profilo se lo ritrova, se nessun altro in rosa ha lo stesso.
update public.league_members m set shirt_number = p.jersey_number
from public.profiles p
where p.id = m.user_id and m.status = 'active' and p.jersey_number is not null
  and not exists (
    select 1 from public.league_members o join public.profiles q on q.id = o.user_id
    where o.league_id = m.league_id and o.id <> m.id and o.status = 'active' and q.jersey_number = p.jersey_number);

-- Chi rientra in rosa e trova il suo numero preso, resta senza.
create function private.free_shirt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.league_members o
    where o.league_id = new.league_id and o.id <> new.id and o.status = 'active' and o.shirt_number = new.shirt_number) then
    new.shirt_number := null;
  end if;
  return new;
end $$;
create trigger member_shirt before update on public.league_members for each row
  when (new.status = 'active' and old.status <> 'active' and new.shirt_number is not null) execute function private.free_shirt();

-- Ognuno sceglie il suo; admin e vice anche quello degli altri, chi organizza quello degli ospiti.
create function public.set_shirt_number(p_member uuid, p_number int) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members; who text;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id);
  -- le parentesi servono: senza, il primo "then" chiuderebbe l'if
  if t.id <> me.id and not (case
      when t.user_id is null then me.role <> 'member'
      else me.role = 'admin' or (me.role = 'vice' and t.role in ('organizer', 'member'))
    end) then
    perform private.fail('not_allowed', 'Non hai i permessi per questa operazione.');
  end if;
  if p_number is not null then
    if p_number not between 0 and 99 then perform private.fail('bad_number', 'Il numero di maglia va da 0 a 99.'); end if;
    select name into who from public.members_view
      where league_id = t.league_id and id <> t.id and status = 'active' and shirt_number = p_number;
    if who is not null then perform private.fail('number_taken', 'Il ' || p_number || ' è già di ' || who || '.'); end if;
  end if;
  if t.shirt_number is distinct from p_number then
    update public.league_members set shirt_number = p_number where id = t.id;
    perform private.ping(t.league_id, 'members');
  end if;
end $$;

-- ---------------------------------------------------------------- assist senza marcatore

alter table public.match_participants add column extra_assists smallint not null default 0 check (extra_assists between 0 and 99);

-- Chi esce dal risultato non si porta dietro gli assist.
create function private.free_assists() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.extra_assists := 0;
  return new;
end $$;
create trigger participant_assists before insert or update on public.match_participants for each row
  when (new.extra_assists > 0 and not new.played) execute function private.free_assists();

-- Le squadre con piu' assist senza marcatore che gol senza marcatore.
create function private.extra_assists_over(p_match uuid, p_score_a int, p_score_b int) returns public.team_side[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.team), '{}') from (
    select p.team from public.match_participants p where p.match_id = p_match and p.played and p.team is not null
    group by p.team
    having sum(p.extra_assists) > case p.team when 'A' then p_score_a else p_score_b end
      - (select count(*) from public.goals g where g.match_id = p_match and g.team = p.team)
  ) x
$$;

-- ---------------------------------------------------------------- viste (le colonne nuove vanno in fondo)

create or replace view public.roster_view with (security_invoker = true) as
select p.match_id, p.member_id, p.league_id, p.response, p.responded_at, p.team, p.played_role, p.played, g.slot,
  coalesce(g.slot <= m.max_players, false) as in_squad,
  coalesce(g.slot > m.max_players, false) as waitlisted,
  p.paid_at, p.spot, p.brought_by, p.extra_assists
from public.match_participants p
join public.matches m on m.id = p.match_id
left join lateral (
  select count(*)::int as slot from public.match_participants q
  where q.match_id = p.match_id and q.response = 'going'
    and (q.going_since, q.member_id) <= (p.going_since, p.member_id)
) g on p.response = 'going';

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
  coalesce(p.card_style, 'classic') as card_style,
  m.shirt_number
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- ---------------------------------------------------------------- dove si contano gli assist

create function private.patch(p_function regproc, p_from text, p_to text) returns void
language plpgsql set search_path = '' as $$
declare d text := pg_get_functiondef(p_function); n text;
begin
  n := replace(d, p_from, p_to);
  if n = d then raise exception '% non riconosciuta: %', p_function, p_from; end if;
  execute n;
end $$;

select private.patch('public.save_result', 'select voting_hours into hours from public.leagues where id = m.league_id;',
$b$-- assist senza marcatore: chi manda il campo decide; le app di prima non lo conoscono, e restano finche' ci stanno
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

  select voting_hours into hours from public.leagues where id = m.league_id;$b$);

select private.patch('private.member_stats', 'and g.assist_id = p.member_id) as a',
  'and g.assist_id = p.member_id) + p.extra_assists as a');
select private.patch('public.get_member_history', 'and g.assist_id = p_member)::int,',
  'and g.assist_id = p_member)::int + p.extra_assists,');
select private.patch('private.recompute_overalls', 'and x.assist_id = mr.member_id)::int as assists',
  'and x.assist_id = mr.member_id)::int + p.extra_assists as assists');

-- Unendo un ospite al suo profilo passano anche assist e numero.
select private.patch('private.merge_members', 'declare l uuid;', 'declare num smallint; l uuid;');
select private.patch('private.merge_members', 'p.paid_at, p.spot,', 'p.paid_at, p.spot, p.extra_assists,');
select private.patch('private.merge_members', 'played_role, played, paid_at, spot)', 'played_role, played, paid_at, spot, extra_assists)');
select private.patch('private.merge_members', 'r.paid_at, r.spot);', 'r.paid_at, r.spot, r.extra_assists);');
select private.patch('private.merge_members', 'spot = r.spot, played = true,', 'spot = r.spot, extra_assists = r.extra_assists, played = true,');
select private.patch('private.merge_members', 'delete from public.league_members where id = p_from;',
$b$delete from public.league_members where id = p_from returning shirt_number into num;
  update public.league_members set shirt_number = num where id = p_into and shirt_number is null
    and not exists (select 1 from public.league_members o where o.league_id = l and o.id <> p_into and o.status = 'active' and o.shirt_number = num);$b$);

drop function private.patch(regproc, text, text);

-- ---------------------------------------------------------------- permessi

revoke execute on function public.set_shirt_number(uuid, int) from public, anon;
grant execute on function public.set_shirt_number(uuid, int) to authenticated;
revoke execute on function private.free_shirt(), private.free_assists(), private.extra_assists_over(uuid, int, int) from public;
