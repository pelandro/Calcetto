-- L'Overall ricalibrato per chi gioca meno di una volta a settimana, e la stagione che non riparte da zero.
--  * ogni partita muove un quarto in piu' di prima: in 10-15 partite si arriva al proprio livello;
--  * a ogni nuova stagione si riparte fra 60 e quanto si valeva: meta' di quello che si era guadagnato,
--    piu' il 40% del vantaggio con cui si era partiti. Chi va forte per piu' stagioni parte sempre piu' in alto.

create table private.season_starts (
  season_id uuid not null references public.seasons on delete cascade,
  member_id uuid not null references public.league_members on delete cascade,
  overall numeric(5, 2) not null,
  primary key (season_id, member_id)
);
create index on private.season_starts (member_id);
alter table private.season_starts enable row level security;
revoke all on private.season_starts from public, anon, authenticated;

-- Chi chiude sempre a 90 riparte da 75, poi 81, 83 e non oltre 85: il 90 va rimeritato.
create function private.season_start(p_start numeric, p_end numeric) returns numeric
language sql immutable set search_path = '' as $$
  select round(60 + 0.5 * (p_end - 60) + 0.4 * (p_start - 60))
$$;
revoke execute on function private.season_start(numeric, numeric) from public, anon, authenticated;

create or replace function private.match_xp(
  p_overall numeric, p_rated int, p_rating numeric, p_role public.player_role,
  p_goals int, p_assists int, p_conceded int, p_mvp boolean, p_par numeric
) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  vote int := round(50 * p_rating - 5 * p_overall);
  goals int := round(40 * p_goals / p_par);
  assists int := round(25 * p_assists / p_par);
  defense int := round(greatest(0, 1 - p_conceded / p_par) * case p_role when 'POR' then 60 when 'DIF' then 40 when 'ATT' then 0 else 15 end);
  mvp int := case when p_mvp then 15 else 0 end;
  played constant int := 15;
  -- quello che si fa in campo vale al massimo 50, e una partita sola sta fra poco piu' di un punto in giu' e due e mezzo in su
  earned int := least(125, greatest(-60, vote + played + least(50, goals + assists + defense + mvp)));
  -- le prime cinque partite valgono doppio: il 60 di partenza e' uguale per tutti e dice ancora poco
  debut int := case when p_rated < 5 then earned else 0 end;
  total int := round(50 * (least(99, greatest(40, p_overall + (earned + debut) / 50.0)) - p_overall));
begin
  return jsonb_build_object('vote', vote, 'played', played, 'goals', goals, 'assists', assists, 'defense', defense, 'mvp', mvp,
    'debut', debut, 'limit', total - debut - vote - played - goals - assists - defense - mvp, 'total', total);
end $$;

-- Una sola catena per giocatore: le stagioni in ordine, e al passaggio si riparte da private.season_start.
create or replace function private.recompute_overalls(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  cur_member uuid; cur_season uuid;
  now_at numeric; start_at numeric; n int;
  before numeric; gained jsonb;
begin
  delete from private.season_starts where season_id in (select id from public.seasons where league_id = p_league);
  for r in
    with games as (
      -- la media gol guarda le ultime venti partite, questa compresa; finche' sono meno di cinque si completa con 5 gol a testa
      select id, season_id, starts_at, score_a, score_b,
        greatest(2, (sum(score_a + score_b) over w / 2.0 + 5 * greatest(0, 5 - count(*) over w)) / greatest(5, count(*) over w)) as par
      from public.matches where league_id = p_league and status = 'closed'
      window w as (order by starts_at, id rows between 19 preceding and current row)
    ), scores as (
      select mr.match_id, mr.member_id, mr.rating, mr.is_mvp, mr.overall_before, mr.overall_after, mr.season_overall_after, mr.xp,
        g.season_id, g.starts_at, g.par, p.played_role,
        case p.team when 'A' then g.score_b else g.score_a end as conceded,
        (select count(*) from public.goals x where x.match_id = g.id and x.scorer_id = mr.member_id and not x.own_goal)::int as goals,
        (select count(*) from public.goals x where x.match_id = g.id and x.assist_id = mr.member_id)::int as assists
      from games g
      join public.match_ratings mr on mr.match_id = g.id
      join public.match_participants p on p.match_id = g.id and p.member_id = mr.member_id
    ), terms as (
      select id, row_number() over (order by started_at, id) as k from public.seasons where league_id = p_league
    ), people as (
      select s.member_id, min(t.k) as first_k from scores s join terms t on t.id = s.season_id group by s.member_id
    )
    -- anche le stagioni saltate: chi non gioca tiene la partenza ma perde un decimo del vantaggio
    select pe.member_id as who, t.id as term, t.k > pe.first_k as inherited,
      s.match_id, s.rating, s.is_mvp, s.overall_before, s.overall_after, s.season_overall_after, s.xp,
      s.par, s.played_role, s.conceded, s.goals, s.assists
    from people pe
    join terms t on t.k >= pe.first_k
    left join scores s on s.member_id = pe.member_id and s.season_id = t.id
    order by pe.member_id, t.k, s.starts_at, s.match_id
  loop
    if cur_member is distinct from r.who then
      cur_member := r.who; cur_season := null; now_at := 60; start_at := 60; n := 0;
    end if;
    if cur_season is distinct from r.term then
      if cur_season is not null then now_at := private.season_start(start_at, now_at); end if;
      cur_season := r.term; start_at := now_at;
      if r.inherited then
        insert into private.season_starts (season_id, member_id, overall) values (r.term, r.who, now_at)
          on conflict (season_id, member_id) do update set overall = excluded.overall;
      end if;
    end if;
    continue when r.match_id is null;
    before := now_at; gained := null;
    if r.rating is not null then
      gained := private.match_xp(now_at, n, r.rating, r.played_role, r.goals, r.assists, r.conceded, r.is_mvp, r.par);
      now_at := now_at + (gained ->> 'total')::int / 50.0;
      n := n + 1;
    end if;
    -- season_overall_after resta uguale a overall_after: la leggono le copie di sicurezza e le versioni di prima
    if (r.overall_before, r.overall_after, r.season_overall_after, r.xp) is distinct from (before, now_at, now_at, gained) then
      update public.match_ratings set overall_before = before, overall_after = now_at, season_overall_after = now_at, xp = gained
        where match_id = r.match_id and member_id = r.who;
    end if;
  end loop;
end $$;

create or replace function private.member_stats(p_league uuid, p_season uuid) RETURNS TABLE(member_id uuid, played integer, wins integer, draws integer, losses integer, goals integer, assists integer, own_goals integer, mvps integer, rated integer, avg_rating numeric, last_rating numeric, form_avg numeric, form jsonb, rating_stddev numeric, overall numeric, overall_delta numeric, clean_sheets integer, conceded integer, roles jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with target as (
    -- la stagione chiesta, o quella in corso
    select coalesce(p_season, (select id from public.seasons where league_id = p_league and status = 'active')) as id
  ), games as (
    select p.member_id, p.played_role as role, m.id as match_id, m.starts_at,
      coalesce(m.season_id = (select id from target), false) as in_target,
      case p.team when 'A' then m.score_a else m.score_b end as gf,
      case p.team when 'A' then m.score_b else m.score_a end as ga,
      r.rating, coalesce(r.is_mvp, false) as is_mvp,
      r.overall_after as ovr, r.overall_after - r.overall_before as gained,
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
      row_number() over (partition by member_id, rating is null order by starts_at desc, match_id desc) end as rn,
      case when rating is not null then
      row_number() over (partition by member_id, rating is null, in_target order by starts_at desc, match_id desc) end as target_rn
    from games
  ), recent as (
    select member_id, round(avg(rating) filter (where rn <= 5), 2) as form_avg,
      max(rating) filter (where rn = 1) as last_rating,
      max(ovr) filter (where in_target and target_rn = 1) as target_ovr,
      max(ovr) filter (where rn = 1) as last_ovr, max(gained) filter (where rn = 1) as gained,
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
    round(stddev_pop(g.rating), 2),
    -- l'ultima partita votata della stagione; se non ce ne sono, l'Overall con cui la stagione e' cominciata
    coalesce(max(rc.target_ovr),
      (select s.overall from private.season_starts s where s.season_id = (select id from target) and s.member_id = g.member_id),
      case when p_season is null then max(rc.last_ovr) end),
    max(rc.gained),
    (count(*) filter (where ga = 0))::int, sum(ga)::int,
    (select jsonb_object_agg(b.role, b.j) from by_role b where b.member_id = g.member_id)
  from games g left join recent rc on rc.member_id = g.member_id
  group by g.member_id
$$;

create or replace function public.close_season(p_season uuid, p_new_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.seasons; me public.league_members; n uuid; pending timestamptz;
begin
  select * into s from public.seasons where id = p_season for update;
  me := private.require_member(s.league_id, 'vice');
  if s.status = 'archived' then perform private.fail('already_closed', 'Questa stagione è già archiviata.'); end if;
  if exists (select 1 from public.matches where season_id = p_season and status = 'voting') then
    perform private.fail('voting_open', 'C''è una votazione ancora aperta. Chiudila prima di archiviare la stagione.');
  end if;
  -- senza questo controllo finirebbe in silenzio nella stagione nuova
  select min(starts_at) into pending from public.matches where season_id = p_season and status = 'scheduled' and starts_at <= now();
  if pending is not null then
    perform private.fail('result_missing', 'La partita di ' || private.it_when(pending, (select timezone from public.leagues where id = s.league_id))
      || ' non ha ancora un risultato. Registralo, o annulla la partita, poi archivia la stagione.');
  end if;
  update public.seasons set status = 'archived', ended_at = now() where id = p_season;
  perform private.store_awards(p_season);
  insert into public.seasons (league_id, name) values (s.league_id, btrim(p_new_name)) returning id into n;
  update public.matches set season_id = n where season_id = p_season and status = 'scheduled';
  -- l'Overall di partenza della stagione nuova si vede subito, prima ancora di giocare
  perform private.recompute_overalls(s.league_id);
  perform private.audit(s.league_id, null, me.id, 'season_closed', jsonb_build_object('season', s.name, 'new_season', btrim(p_new_name)));
  perform private.notify(private.active_members(s.league_id, me.id), null, s.league_id, 'season_closed',
    'Stagione conclusa', s.name || ' è in archivio: guarda i premi. Ora si gioca per ' || btrim(p_new_name) || ': l''Overall riparte in base a com''è andata.');
  perform private.ping(s.league_id, 'season');
  return n;
end $$;

select private.recompute_overalls(id) from public.leagues;
