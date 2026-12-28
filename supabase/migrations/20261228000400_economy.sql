-- Meno spazio e meno lavoro a vuoto. Nessuna regola dell'app cambia.

-- pg_cron annota ogni esecuzione e non cancella mai: con un giro ogni 30 secondi sono oltre un milione di righe l'anno.
-- Due giorni bastano per capire cosa e' successo se qualcosa non parte.
select cron.schedule('terzo-tempo-pulizia', '17 3 * * *',
  $$delete from cron.job_run_details where start_time < now() - interval '2 days'$$);

-- Le statistiche cercano "i gol di questo giocatore in questa partita": un indice solo invece di incrociarne due.
create index goals_scorer_match on public.goals (scorer_id, match_id);
create index goals_assist_match on public.goals (assist_id, match_id);
drop index public.goals_scorer_id_idx;
drop index public.goals_assist_id_idx;

-- Ognuno tiene una foto, e quella vecchia si elimina quando se ne carica un'altra. Il tetto serve solo
-- a impedire che un account riempia lo spazio di tutti.
create function private.own_photos() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from storage.objects
  where bucket_id = 'avatars' and name like (select auth.uid())::text || '/%'
$$;
revoke execute on function private.own_photos() from public;
grant execute on function private.own_photos() to authenticated;
create policy "poche foto a testa" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'avatars' or private.own_photos() < 10);
