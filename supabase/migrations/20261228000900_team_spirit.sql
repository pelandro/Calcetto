-- La squadra oltre la partita: chiamare un sostituto, le intese fra compagni, i record. E lo stile della propria carta.

-- ---------------------------------------------------------------- cerca un sostituto

-- Quando chi organizza ha chiamato per l'ultima volta chi non ha ancora detto di si'.
alter table public.matches add column called_at timestamptz;

-- Manca qualcuno: un tocco avvisa chi e' in forse o non ha risposto. Non piu' di una volta ogni sei ore.
create function public.call_substitutes(p_match uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id, 'organizer');
  need int := (m.max_players + 1) / 2;
  here int := cardinality(private.in_squad(p_match));
  who uuid[];
begin
  if m.status <> 'scheduled' or m.starts_at <= now() then perform private.fail('bad_state', 'La partita è già cominciata.'); end if;
  if here >= need then perform private.fail('full', 'Siete già abbastanza per giocare.'); end if;
  if m.called_at > now() - interval '6 hours' then perform private.fail('too_soon', 'Li hai già avvisati da poco. Aspetta qualche ora prima di riprovare.'); end if;
  select array_agg(lm.id) into who from public.league_members lm
    left join public.match_participants p on p.match_id = p_match and p.member_id = lm.id
    where lm.league_id = m.league_id and lm.status = 'active' and lm.user_id is not null and lm.id <> me.id
      and (p.response is null or p.response = 'maybe');
  if who is null then perform private.fail('nobody', 'Hanno già risposto tutti.'); end if;
  update public.matches set called_at = now() where id = p_match;
  perform private.notify(who, p_match, m.league_id, 'rsvp_reminder',
    case need - here when 1 then 'Manca un giocatore' else 'Mancano ' || need - here || ' giocatori' end,
    'Per ' || private.it_when(m.starts_at, (select timezone from public.leagues where id = m.league_id)) || ', ' || m.venue || '. Ci sei?');
  perform private.ping(m.league_id, 'roster', p_match);
  return cardinality(who);
end $$;

-- ---------------------------------------------------------------- intese

-- Ogni coppia che ha giocato dalla stessa parte: partite, vittorie e assist dell'uno per l'altro. p_season nullo = da sempre.
create function public.get_partnerships(p_league uuid, p_season uuid default null)
returns table (a uuid, b uuid, played int, wins int, a_to_b int, b_to_a int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return query
    with games as (
      select m.id, p.member_id, p.team, case p.team when 'A' then m.score_a > m.score_b else m.score_b > m.score_a end as won
      from public.matches m join public.match_participants p on p.match_id = m.id and p.played
      where m.league_id = p_league and m.status in ('voting', 'closed') and (p_season is null or m.season_id = p_season)
    ), pairs as (
      select x.member_id as a, y.member_id as b, count(*)::int as played, (count(*) filter (where x.won))::int as wins
      from games x join games y on y.id = x.id and y.team = x.team and x.member_id < y.member_id
      group by 1, 2
    ), passes as (
      select g.assist_id as giver, g.scorer_id as taker, count(*)::int as n
      from public.goals g join public.matches m on m.id = g.match_id
      where m.league_id = p_league and m.status in ('voting', 'closed') and (p_season is null or m.season_id = p_season)
        and g.assist_id is not null and not g.own_goal
      group by 1, 2
    )
    select p.a, p.b, p.played, p.wins, coalesce(ab.n, 0), coalesce(ba.n, 0)
    from pairs p
    left join passes ab on ab.giver = p.a and ab.taker = p.b
    left join passes ba on ba.giver = p.b and ba.taker = p.a;
end $$;

-- ---------------------------------------------------------------- record

-- Le partite giocate, con `ours` vero quando dall'altra parte c'erano gli avversari e non meta' di noi:
-- vittorie della squadra e record contano solo quelle.
create function private.played_games(p_league uuid, p_season uuid)
returns table (id uuid, starts_at timestamptz, status public.match_status, score_a int, score_b int, ours boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.starts_at, m.status, m.score_a, m.score_b,
    count(*) filter (where p.team = 'B') * 2 < count(*) filter (where p.team = 'A')
  from public.matches m left join public.match_participants p on p.match_id = m.id and p.played
  where m.league_id = p_league and m.status in ('voting', 'closed') and (p_season is null or m.season_id = p_season)
  group by m.id
$$;

-- Il bilancio della squadra. `played` conta tutte le partite, il resto solo quelle contro altri. p_season nullo = da sempre.
create function public.get_team_record(p_league uuid, p_season uuid default null)
returns table (played int, wins int, draws int, losses int, goals_for int, goals_against int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return query
    select count(*)::int, (count(*) filter (where ours and score_a > score_b))::int, (count(*) filter (where ours and score_a = score_b))::int,
      (count(*) filter (where ours and score_a < score_b))::int, coalesce(sum(score_a) filter (where ours), 0)::int, coalesce(sum(score_b) filter (where ours), 0)::int
    from private.played_games(p_league, p_season);
end $$;

-- I primati di sempre. A pari merito tornano tutti; i record con un solo protagonista comune (vittoria, serie) hanno member_id vuoto.
create function public.get_records(p_league uuid)
returns table (kind text, member_id uuid, match_id uuid, value numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return query
    with games as (
      select g.*, row_number() over (order by g.starts_at, g.id) as n from private.played_games(p_league, null) g
    ), against as (
      select g.*, row_number() over (order by g.n) as j from games g where g.ours
    ), mine as (
      select g.id, g.n, g.status, p.member_id as who, row_number() over (partition by p.member_id order by g.n) as k,
        (select count(*) from public.goals x where x.match_id = g.id and x.scorer_id = p.member_id and not x.own_goal) as goals
      from games g join public.match_participants p on p.match_id = g.id and p.played
    ), scored as (
      select *, row_number() over (partition by who order by n) as j from mine where goals > 0
    ), all_records as (
      -- la vittoria piu' larga: a pari scarto quella con piu' gol, poi la piu' recente
      (select 'win' as kind, null::uuid as who, g.id as game, (g.score_a - g.score_b)::numeric as v
        from against g where g.score_a > g.score_b order by 4 desc, g.score_a desc, g.n desc limit 1)
      union all
      (select 'win_streak', null, (array_agg(w.id order by w.n desc))[1], count(*)::numeric
        from (select g.id, g.n, g.j - row_number() over (order by g.n) as run from against g where g.score_a > g.score_b) w
        group by w.run having count(*) > 1 order by 4 desc, max(w.n) desc limit 1)
      union all
      select 'goals', who, id, mine.goals from mine where mine.goals > 1
      union all
      select 'rating', r.member_id, r.match_id, r.rating
        from public.match_ratings r join games g on g.id = r.match_id and g.status = 'closed' where r.rating is not null
      union all
      select 'played_streak', who, (array_agg(id order by n desc))[1], count(*) from mine group by who, n - k having count(*) > 2
      union all
      select 'goal_streak', who, (array_agg(id order by n desc))[1], count(*) from scored group by who, k - j having count(*) > 1
    ), best as (
      select *, rank() over (partition by r.kind order by r.v desc) as pos from all_records r
    )
    select distinct on (x.kind, x.who) x.kind, x.who, x.game, x.v
    from best x join games g on g.id = x.game where x.pos = 1
    order by x.kind, x.who, g.n desc;
end $$;

-- ---------------------------------------------------------------- stile della carta

alter table public.profiles add column card_style text not null default 'classic' check (card_style in ('classic', 'club'));
grant update (card_style) on public.profiles to authenticated;

create or replace view public.members_view with (security_invoker = true) as
select m.id, m.league_id, m.user_id, m.role, m.status, m.joined_at,
  m.user_id is null as is_guest,
  coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.full_name), ''), m.guest_name, 'Giocatore') as name,
  p.full_name, p.avatar_path, p.jersey_number, p.secondary_role, p.bio,
  coalesce(p.primary_role, m.guest_role, 'JOL') as primary_role,
  p.birth_date, p.tag, p.foot,
  exists (select 1 from public.match_participants x where x.member_id = m.id and x.played) as has_played,
  coalesce(p.card_style, 'classic') as card_style
from public.league_members m
left join public.profiles p on p.id = m.user_id;

-- ---------------------------------------------------------------- permessi

revoke execute on function public.call_substitutes(uuid), public.get_partnerships(uuid, uuid), public.get_records(uuid), public.get_team_record(uuid, uuid) from public, anon;
grant execute on function public.call_substitutes(uuid), public.get_partnerships(uuid, uuid), public.get_records(uuid), public.get_team_record(uuid, uuid) to authenticated;
revoke execute on function private.played_games(uuid, uuid) from public;
