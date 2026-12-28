-- Overall a esperienza. Si parte da 60; ogni partita votata da' o toglie XP e 50 XP valgono un punto.
-- Il voto conta rispetto al proprio livello (al 72 il voto alla pari e' 7,2): piu' sali e piu' e' difficile,
-- quindi vince chi gioca meglio e non chi gioca di piu'. Spiegazione e prove in docs/OVERALL.md.

alter table public.match_ratings add column xp jsonb;
comment on column public.match_ratings.xp is 'Da dove arrivano gli XP della partita: la somma delle voci e'' sempre total.';

-- Gli XP di una partita, voce per voce. p_par: gol che una squadra segna di solito nella lega.
create function private.match_xp(
  p_overall numeric, p_rated int, p_rating numeric, p_role public.player_role, p_goals int, p_assists int, p_conceded int, p_mvp boolean, p_par numeric
) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  vote int := round(40 * p_rating - 4 * p_overall);
  goals int := round(32 * p_goals / p_par);
  assists int := round(20 * p_assists / p_par);
  defense int := round(greatest(0, 1 - p_conceded / p_par) * case p_role when 'POR' then 48 when 'DIF' then 32 when 'ATT' then 0 else 12 end);
  mvp int := case when p_mvp then 12 else 0 end;
  played constant int := 12;
  -- quello che si fa in campo vale al massimo 40, e una partita sola non sposta piu' di un punto in giu' o due in su
  earned int := least(100, greatest(-50, vote + played + least(40, goals + assists + defense + mvp)));
  -- le prime cinque partite valgono doppio: il 60 di partenza e' uguale per tutti e dice ancora poco
  debut int := case when p_rated < 5 then earned else 0 end;
  total int := round(50 * (least(99, greatest(40, p_overall + (earned + debut) / 50.0)) - p_overall));
begin
  return jsonb_build_object('vote', vote, 'played', played, 'goals', goals, 'assists', assists, 'defense', defense, 'mvp', mvp,
    'debut', debut, 'limit', total - debut - vote - played - goals - assists - defense - mvp, 'total', total);
end $$;

-- Ricalcola tutta la storia, in ordine di partita. La classifica di stagione segue le stesse regole ripartendo da 60.
create or replace function private.recompute_overalls(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  cur_member uuid; cur_season uuid;
  now_at numeric; season_at numeric; n int; season_n int;
  before numeric; gained jsonb;
begin
  for r in
    with games as (
      -- la media gol guarda le ultime venti partite, questa compresa; finche' sono meno di cinque si completa con 5 gol a testa
      select id, season_id, starts_at, score_a, score_b,
        greatest(2, (sum(score_a + score_b) over w / 2.0 + 5 * greatest(0, 5 - count(*) over w)) / greatest(5, count(*) over w)) as par
      from public.matches where league_id = p_league and status = 'closed'
      window w as (order by starts_at, id rows between 19 preceding and current row)
    )
    select mr.*, g.season_id, g.par, p.played_role,
      case p.team when 'A' then g.score_b else g.score_a end as conceded,
      (select count(*) from public.goals x where x.match_id = g.id and x.scorer_id = mr.member_id and not x.own_goal)::int as goals,
      (select count(*) from public.goals x where x.match_id = g.id and x.assist_id = mr.member_id)::int as assists
    from games g
    join public.match_ratings mr on mr.match_id = g.id
    join public.match_participants p on p.match_id = g.id and p.member_id = mr.member_id
    order by mr.member_id, g.starts_at, g.id
  loop
    if cur_member is distinct from r.member_id then
      cur_member := r.member_id; cur_season := null; now_at := 60; n := 0;
    end if;
    if cur_season is distinct from r.season_id then
      cur_season := r.season_id; season_at := 60; season_n := 0;
    end if;
    before := now_at; gained := null;
    if r.rating is not null then
      gained := private.match_xp(now_at, n, r.rating, r.played_role, r.goals, r.assists, r.conceded, r.is_mvp, r.par);
      now_at := now_at + (gained ->> 'total')::int / 50.0;
      season_at := season_at + (private.match_xp(season_at, season_n, r.rating, r.played_role, r.goals, r.assists, r.conceded, r.is_mvp, r.par) ->> 'total')::int / 50.0;
      n := n + 1; season_n := season_n + 1;
    end if;
    if (r.overall_before, r.overall_after, r.season_overall_after, r.xp) is distinct from (before, now_at, season_at, gained) then
      update public.match_ratings set overall_before = before, overall_after = now_at, season_overall_after = season_at, xp = gained
        where match_id = r.match_id and member_id = r.member_id;
    end if;
  end loop;
end $$;

drop function private.to_overall(numeric);

-- Come prima; cambia solo la variazione dopo la prima partita, che si misura dal 60 di partenza.
create or replace function private.member_stats(p_league uuid, p_season uuid)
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
    round(stddev_pop(g.rating), 2), max(rc.ovr), max(rc.ovr) - coalesce(max(rc.prev_ovr), 60),
    (count(*) filter (where ga = 0))::int, sum(ga)::int,
    (select jsonb_object_agg(b.role, b.j) from by_role b where b.member_id = g.member_id)
  from games g left join recent rc on rc.member_id = g.member_id
  group by g.member_id
$$;

-- Come prima, con gli XP di ogni partita.
drop function public.get_member_history(uuid);
create function public.get_member_history(p_member uuid)
returns table (
  match_id uuid, season_id uuid, starts_at timestamptz, venue text, team public.team_side, played_role public.player_role,
  team_a_name text, team_b_name text, score_a smallint, score_b smallint, status public.match_status,
  goals int, assists int, rating numeric, votes_count smallint, rank smallint, is_mvp boolean,
  overall_before numeric, overall_after numeric, xp jsonb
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
      r.rating, r.votes_count, r.rank, coalesce(r.is_mvp, false), r.overall_before, r.overall_after, r.xp
    from public.match_participants p
    join public.matches m on m.id = p.match_id and m.status in ('voting', 'closed')
    left join public.match_ratings r on r.match_id = m.id and r.member_id = p_member and m.status = 'closed'
    where p.member_id = p_member and p.played
    order by m.starts_at, m.id;
end $$;

revoke execute on function public.get_member_history(uuid) from public, anon;
grant execute on function public.get_member_history(uuid) to authenticated;
revoke execute on function private.match_xp(numeric, int, numeric, public.player_role, int, int, int, boolean, numeric) from public;

-- Le partite gia' giocate contano dalla prima.
select private.recompute_overalls(id) from public.leagues;
