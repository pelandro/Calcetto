-- Unendo un ospite al suo profilo, le schede dell'ospite venivano ricopiate senza «chi le puo' leggere»:
-- tornavano segrete, e i voti che aveva dato sparivano da «Chi ha votato cosa» (nelle medie restavano).
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.merge_members'::regproc);
  n := replace(d, 'request_id, submitted_at)', 'request_id, submitted_at, visibility)');
  n := replace(n, 'request_id, submitted_at from public.ballots', 'request_id, submitted_at, visibility from public.ballots');
  if length(n) - length(d) <> 24 then raise exception 'merge_members non riconosciuta: % caratteri', length(n) - length(d); end if;
  execute n;
end $$;

-- La partita del 27 dicembre 2026 e' stata caricata a mano con tutte le schede leggibili da tutti: si rimettono cosi'.
-- Altrove non serve: un ospite non vota dall'app, quindi le sue schede vengono solo da quel caricamento.
do $$
declare restored int; r record;
begin
  update public.ballots b set visibility = 'everyone' from public.matches m
    where m.id = b.match_id and (m.starts_at at time zone 'Europe/Rome')::date = date '2026-12-27'
      and m.status = 'closed' and m.vote_visibility = 'everyone' and b.visibility <> 'everyone';
  get diagnostics restored = row_count;
  -- solo conteggi, per controllare dal registro del flusso che la partita sia intera
  for r in
    select
      (select count(*) from public.match_participants p where p.match_id = m.id and p.played) as in_campo,
      (select count(*) from public.ballots b where b.match_id = m.id) as schede,
      (select count(*) from public.votes v where v.match_id = m.id) as voti,
      (select sum(v.score) from public.votes v where v.match_id = m.id) as somma,
      (select count(*) from public.match_ratings x where x.match_id = m.id and x.rating is not null) as pagelle,
      (select count(*) from public.goals g where g.match_id = m.id) as gol,
      m.status, m.score_a, m.score_b
    from public.matches m where (m.starts_at at time zone 'Europe/Rome')::date = date '2026-12-27'
  loop
    raise notice 'Partita del 27/12 (%): % schede rimesse leggibili; in campo %, schede %, voti %, somma %, pagelle %, gol %, risultato %-%',
      r.status, restored, r.in_campo, r.schede, r.voti, r.somma, r.pagelle, r.gol, r.score_a, r.score_b;
  end loop;
end $$;
