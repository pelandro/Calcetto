-- Il vice sta fra chi amministra e chi organizza: l'enum e' ordinato dal ruolo piu' alto al piu' basso.
-- Un valore nuovo si puo' usare solo dopo averlo salvato: per questo sta in un file a parte.
alter type public.member_role add value if not exists 'vice' after 'admin';
