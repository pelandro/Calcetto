-- Overall, pagelle, statistiche e premi. Tutto derivato da presenze, risultati, gol e voti.

-- Overall = 40 + 10 x (media ponderata - 4), fra 40 e 100.
create function private.to_overall(p_avg numeric) returns numeric
language sql immutable as $$
  select round(least(100, greatest(40, 40 + 10 * (p_avg - 4))), 2)
$$;

-- Ricalcola tutta la storia Overall della lega, in ordine di partita.
-- Ogni partita successiva riduce il peso delle precedenti: dopo 12 partite un voto vale la meta'.
-- Rifare il conto da zero costa poco e rende ogni correzione automaticamente coerente.
create function private.recompute_overalls(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  decay constant numeric := power(0.5::numeric, 1.0 / 12);
  r record;
  cur_member uuid; cur_season uuid;
  s numeric; w numeric; ss numeric; sw numeric;
  before numeric; after numeric;
begin
  for r in
    select mr.match_id, mr.member_id, mr.rating, m.season_id
    from public.match_ratings mr join public.matches m on m.id = mr.match_id
    where m.league_id = p_league and m.status = 'closed'
    order by mr.member_id, m.starts_at, m.id
  loop
    if cur_member is distinct from r.member_id then
      cur_member := r.member_id; cur_season := null; s := 0; w := 0; after := null;
    end if;
    if cur_season is distinct from r.season_id then
      cur_season := r.season_id; ss := 0; sw := 0;
    end if;
    before := after;
    if r.rating is not null then
      s := s * decay + r.rating;   w := w * decay + 1;
      ss := ss * decay + r.rating; sw := sw * decay + 1;
      after := private.to_overall(s / w);
    end if;
    update public.match_ratings
      set overall_before = before, overall_after = after,
          season_overall_after = case when sw > 0 then private.to_overall(ss / sw) end
      where match_id = r.match_id and member_id = r.member_id;
  end loop;
end $$;

-- Pagella di una partita: media, numero di voti, posizione, MVP (ex aequo compreso).
create function private.compute_ratings(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.match_ratings where match_id = p_match;
  with settings as (
    select l.min_ballots from public.matches m join public.leagues l on l.id = m.league_id where m.id = p_match
  ), agg as (
    select p.member_id, count(v.score)::int as n, round(avg(v.score), 2) as media
    from public.match_participants p
    left join public.votes v on v.match_id = p.match_id and v.target_id = p.member_id
    where p.match_id = p_match and p.played
    group by p.member_id
  ), valid as (
    select a.member_id, a.n, case when a.n >= s.min_ballots then a.media end as rating from agg a, settings s
  ), ranked as (
    select *, case when rating is not null then rank() over (order by rating desc nulls last) end as pos from valid
  )
  insert into public.match_ratings (match_id, member_id, rating, votes_count, rank, is_mvp)
  select p_match, member_id, rating, n, pos, coalesce(pos = 1, false) from ranked;
end $$;

-- Statistiche per tesserato. p_season nullo = carriera nella lega.
create function private.member_stats(p_league uuid, p_season uuid)
returns table (
  member_id uuid, played int, wins int, draws int, losses int, goals int, assists int, own_goals int,
  mvps int, rated int, avg_rating numeric, last_rating numeric, form_avg numeric, form jsonb,
  rating_stddev numeric, overall numeric, overall_delta numeric, clean_sheets int, conceded int, roles jsonb
)
language sql stable security definer set search_path = '' as $$
  with games as (
    select p.member_id, p.played_role as role, m.id as match_id, m.starts_at,
      case p.team when 'A' then m.score_a else m.score_b end as gf,
      case p.team when 'A' then m.score_b else m.score_a end as ga,
      r.rating, coalesce(r.is_mvp, false) as is_mvp,
      case when p_season is null then r.overall_after else r.season_overall_after end as ovr,
      (select count(*) from public.goals g where g.match_id = m.id and g.scorer_id = p.member_id and not g.own_goal) as g,
      (select count(*) from public.goals g where g.match_id = m.id and g.scorer_id = p.member_id and g.own_goal) as og,
      (select count(*) from public.goals g where g.match_id = m.id and g.assist_id = p.member_id) as a
    from public.matches m
    join public.match_participants p on p.match_id = m.id and p.played
    left join public.match_ratings r on r.match_id = m.id and r.member_id = p.member_id and m.status = 'closed'
    where m.league_id = p_league and m.status in ('voting', 'closed')
      and (p_season is null or m.season_id = p_season)
  ), ordered as (
    select *, case when rating is not null then
      row_number() over (partition by member_id, rating is null order by starts_at desc, match_id desc) end as rn
    from games
  ), recent as (
    select member_id, round(avg(rating) filter (where rn <= 5), 2) as form_avg,
      max(rating) filter (where rn = 1) as last_rating,
      max(ovr) filter (where rn = 1) as ovr, max(ovr) filter (where rn = 2) as prev_ovr,
      jsonb_agg(rating order by rn desc) filter (where rn <= 5) as form
    from ordered where rn is not null group by member_id
  ), by_role as (
    select member_id, role, jsonb_build_object(
      'played', count(*), 'wins', count(*) filter (where gf > ga), 'clean_sheets', count(*) filter (where ga = 0),
      'conceded', sum(ga), 'rated', count(rating), 'avg_rating', round(avg(rating), 2)) as j
    from games group by member_id, role
  )
  select g.member_id, count(*)::int, (count(*) filter (where gf > ga))::int, (count(*) filter (where gf = ga))::int,
    (count(*) filter (where gf < ga))::int, sum(g.g)::int, sum(g.a)::int, sum(g.og)::int,
    (count(*) filter (where is_mvp))::int, count(g.rating)::int, round(avg(g.rating), 2),
    max(rc.last_rating), max(rc.form_avg), coalesce((select form from recent x where x.member_id = g.member_id), '[]'),
    round(stddev_pop(g.rating), 2), max(rc.ovr), max(rc.ovr) - max(rc.prev_ovr),
    (count(*) filter (where ga = 0))::int, sum(ga)::int,
    (select jsonb_object_agg(b.role, b.j) from by_role b where b.member_id = g.member_id)
  from games g left join recent rc on rc.member_id = g.member_id
  group by g.member_id
$$;

create function public.get_league_stats(p_league uuid, p_season uuid default null)
returns table (
  member_id uuid, played int, wins int, draws int, losses int, goals int, assists int, own_goals int,
  mvps int, rated int, avg_rating numeric, last_rating numeric, form_avg numeric, form jsonb,
  rating_stddev numeric, overall numeric, overall_delta numeric, clean_sheets int, conceded int, roles jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_member(p_league);
  return query select * from private.member_stats(p_league, p_season);
end $$;

-- Tutte le partite giocate da un tesserato, dalla piu' vecchia: alimenta grafici, storico e confronti.
create function public.get_member_history(p_member uuid)
returns table (
  match_id uuid, season_id uuid, starts_at timestamptz, venue text, team public.team_side, played_role public.player_role,
  team_a_name text, team_b_name text, score_a smallint, score_b smallint, status public.match_status,
  goals int, assists int, rating numeric, votes_count smallint, rank smallint, is_mvp boolean,
  overall_before numeric, overall_after numeric
)
language plpgsql stable security definer set search_path = '' as $$
declare l uuid;
begin
  select league_id into l from public.league_members where id = p_member;
  perform private.require_member(l);
  return query
    select m.id, m.season_id, m.starts_at, m.venue, p.team, p.played_role, m.team_a_name, m.team_b_name,
      m.score_a, m.score_b, m.status,
      (select count(*) from public.goals g where g.match_id = m.id and g.scorer_id = p_member and not g.own_goal)::int,
      (select count(*) from public.goals g where g.match_id = m.id and g.assist_id = p_member)::int,
      r.rating, r.votes_count, r.rank, coalesce(r.is_mvp, false), r.overall_before, r.overall_after
    from public.match_participants p
    join public.matches m on m.id = p.match_id and m.status in ('voting', 'closed')
    left join public.match_ratings r on r.match_id = m.id and r.member_id = p_member and m.status = 'closed'
    where p.member_id = p_member and p.played
    order by m.starts_at, m.id;
end $$;

-- Premi di stagione. I pari merito restano tali.
create function private.compute_awards(p_season uuid)
returns table (kind public.award_kind, member_id uuid, value numeric)
language sql stable security definer set search_path = '' as $$
  with s as (
    select se.league_id, l.ranking_min_matches as min_m
    from public.seasons se join public.leagues l on l.id = se.league_id where se.id = p_season
  ), st as (
    select x.*, s.min_m from s, lateral private.member_stats(s.league_id, p_season) x
  ), c as (
    select 'best_player'::public.award_kind k, member_id, avg_rating v, avg_rating o from st where rated >= min_m
    union all select 'top_scorer', member_id, goals, goals from st where goals > 0
    union all select 'top_assist', member_id, assists, assists from st where assists > 0
    union all select 'most_mvp', member_id, mvps, mvps from st where mvps > 0
    union all select 'most_present', member_id, played, played from st where played > 0
    union all select 'most_consistent', member_id, rating_stddev, -rating_stddev from st where rated >= greatest(min_m, 3)
    union all select 'best_keeper', member_id, (roles #>> '{POR,avg_rating}')::numeric, (roles #>> '{POR,avg_rating}')::numeric
      from st where coalesce((roles #>> '{POR,rated}')::int, 0) >= 3
  )
  select k, member_id, v from (select *, rank() over (partition by k order by o desc) r from c) z where r = 1
$$;

create function public.get_season_awards(p_season uuid)
returns table (kind public.award_kind, member_id uuid, value numeric)
language plpgsql stable security definer set search_path = '' as $$
declare s public.seasons;
begin
  select * into s from public.seasons where id = p_season;
  perform private.require_member(s.league_id);
  if s.status = 'archived' then
    return query select a.kind, a.member_id, a.value from public.season_awards a where a.season_id = p_season;
  else
    return query select * from private.compute_awards(p_season);
  end if;
end $$;

create function private.store_awards(p_season uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.season_awards where season_id = p_season;
  insert into public.season_awards (season_id, member_id, kind, value)
    select p_season, member_id, kind, value from private.compute_awards(p_season);
$$;

-- Da chiamare dopo ogni modifica a risultati o voti gia' pubblicati.
create function private.refresh_after_change(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; archived boolean;
begin
  select * into m from public.matches where id = p_match;
  if m.status = 'closed' then perform private.compute_ratings(p_match); end if;
  perform private.recompute_overalls(m.league_id);
  select status = 'archived' into archived from public.seasons where id = m.season_id;
  if archived then perform private.store_awards(m.season_id); end if;
end $$;
