-- Il controllo anti-pausa (invite-site/worker.js) fa questa domanda qualche volta al giorno, perche' Supabase mette in pausa
-- i progetti gratuiti che per una settimana ricevono poche richieste. E' l'unica cosa che si puo' chiamare senza accesso: non legge niente.
create function public.ping() returns boolean language sql stable set search_path = '' as $$ select true $$;
revoke execute on function public.ping() from public, authenticated;
grant execute on function public.ping() to anon;
