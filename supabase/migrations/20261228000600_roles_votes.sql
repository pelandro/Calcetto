-- Vice amministratore e voti leggibili.

-- ---------------------------------------------------------------- vice

-- Il vice manda avanti la lega: giocatori, inviti, stagioni, votazioni, partite gia' giocate.
-- Restano solo a chi amministra: ruoli, regole della lega, lettura dei voti, eliminazione della lega.
do $$
declare f text; d text; n text;
begin
  foreach f in array array['cancel_match', 'restore_match', 'reopen_voting', 'void_ballot', 'close_season', 'rename_season',
    'create_guest_claim', 'merge_guest', 'regenerate_invite_code'] loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    n := replace(replace(d, ', ''admin'');', ', ''vice'');'), 'else ''admin'' end::public.member_role', 'else ''vice'' end::public.member_role');
    if n = d then raise exception '% non riconosciuta', f; end if;
    execute n;
  end loop;
end $$;

create or replace function private.my_managed_leagues() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.league_members
  where user_id = (select auth.uid()) and status = 'active' and role <> 'member'
$$;

create or replace function private.managers(p_league uuid, p_except uuid default null) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.league_members
  where league_id = p_league and status = 'active' and role <> 'member' and id is distinct from p_except
$$;

create or replace function public.set_member_active(p_member uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'vice');
  if t.id = me.id then perform private.fail('self', 'Per uscire usa «Lascia la lega».'); end if;
  -- un vice non puo' mandare via chi gli ha dato il ruolo, ne' un altro vice
  if me.role = 'vice' and t.role <= 'vice' then perform private.fail('not_allowed', 'Solo un admin può rimuovere un admin o un vice.'); end if;
  if p_active then
    update public.league_members set status = 'active', ended_at = null where id = p_member;
  else
    perform private.drop_from_upcoming(p_member, (select name from public.members_view where id = p_member), me.id);
    update public.league_members set status = 'removed', role = 'member', ended_at = now() where id = p_member;
    perform private.release_votings(p_member);
    delete from public.guest_claims where member_id = p_member;
  end if;
  perform private.audit(t.league_id, null, me.id, case when p_active then 'member_restored' else 'member_removed' end,
    jsonb_build_object('member_id', p_member));
  perform private.ping(t.league_id, 'members');
end $$;

create or replace function public.set_member_role(p_member uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'admin');
  if t.user_id is null then perform private.fail('guest', 'Un ospite senza account non può avere permessi.'); end if;
  if t.status <> 'active' then perform private.fail('not_member', 'Questo giocatore non è più nella lega.'); end if;
  if t.role = p_role then return; end if;
  if t.role = 'admin' then perform private.ensure_other_admin(t.league_id, t.id); end if;
  update public.league_members set role = p_role where id = p_member;
  perform private.audit(t.league_id, null, me.id, 'role_changed', jsonb_build_object('member_id', p_member, 'from', t.role, 'to', p_role));
  -- solo se riceve qualcosa in piu'
  if p_role < t.role and p_member <> me.id then
    perform private.notify(array[p_member], null, t.league_id, 'role_changed',
      case p_role when 'admin' then 'Ora amministri la lega' when 'vice' then 'Ora sei vice admin' else 'Ora organizzi anche tu' end,
      case p_role when 'admin' then 'Puoi gestire giocatori, ruoli, regole, stagioni e votazioni.'
        when 'vice' then 'Puoi gestire giocatori, partite, stagioni e votazioni.'
        else 'Puoi creare partite, fare le squadre e registrare i risultati.' end);
  end if;
  perform private.ping(t.league_id, 'members');
end $$;

-- ---------------------------------------------------------------- chi legge i voti

-- secret: nessuno. admins: solo chi amministra. everyone: tutta la lega. In ordine, dal piu' riservato al piu' aperto.
create type public.vote_visibility as enum ('secret', 'admins', 'everyone');

alter table public.leagues add column vote_visibility public.vote_visibility not null default 'admins'
  check (vote_visibility <> 'secret');
grant update (vote_visibility) on public.leagues to authenticated;

-- La regola si fissa quando si apre la votazione: cambiarla dopo non tocca chi sta gia' votando.
-- Le partite di prima restano segrete, perche' chi le ha votate aveva letto che nessuno avrebbe visto i voti.
alter table public.matches add column vote_visibility public.vote_visibility not null default 'secret';

create function private.fix_vote_visibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select vote_visibility into new.vote_visibility from public.leagues where id = new.league_id;
  return new;
end $$;
create trigger match_vote_visibility before update of status on public.matches for each row
  when (old.status = 'scheduled' and new.status = 'voting') execute function private.fix_vote_visibility();

-- Ogni scheda ricorda che cosa e' stato detto a chi l'ha inviata. Le versioni vecchie dell'app
-- promettono il segreto e non mandano niente: la loro scheda resta segreta.
alter table public.ballots add column visibility public.vote_visibility not null default 'secret';

drop function public.submit_ballot(uuid, uuid, jsonb);
create function public.submit_ballot(p_match uuid, p_request uuid, p_votes jsonb, p_visibility public.vote_visibility default 'secret') returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id); missing uuid[]; given uuid[];
begin
  -- stesso invio ritentato dopo una caduta di rete: gia' fatto
  if exists (select 1 from public.ballots where match_id = p_match and voter_id = me.id and request_id = p_request) then return; end if;
  if m.status <> 'voting' then perform private.fail('voting_closed', 'La votazione è chiusa.'); end if;
  if me.id not in (select private.eligible_voters(p_match)) then
    perform private.fail('not_player', 'Può votare solo chi ha giocato.');
  end if;
  select coalesce(array_agg(x), '{}') into missing from private.missing_targets(p_match, me.id) x;
  if cardinality(missing) = 0 then perform private.fail('already_voted', 'Hai già votato questa partita.'); end if;
  select array_agg((v ->> 'member_id')::uuid) into given from jsonb_array_elements(p_votes) v;
  if me.id = any (given) then perform private.fail('self_vote', 'Non puoi votare te stesso.'); end if;
  if not (given <@ missing) then
    perform private.fail('bad_target', 'I giocatori di questa partita sono cambiati. Ricontrolla i voti e invia di nuovo.');
  end if;
  if not (missing <@ given) or cardinality(given) <> cardinality(missing) then
    perform private.fail('incomplete', 'Mancano dei voti: servono tutti i compagni in campo.');
  end if;
  if exists (select 1 from jsonb_array_elements(p_votes) v
    where (v ->> 'score') is null or (v ->> 'score')::numeric not between 4 and 10 or (v ->> 'score')::numeric * 2 <> trunc((v ->> 'score')::numeric * 2)) then
    perform private.fail('bad_score', 'I voti vanno da 4 a 10, di mezzo in mezzo.');
  end if;
  -- mai piu' aperta della partita, ne' di quanto promesso con una scheda precedente
  insert into public.ballots (match_id, voter_id, request_id, visibility) values (p_match, me.id, p_request, least(p_visibility, m.vote_visibility))
    on conflict (match_id, voter_id) do update set request_id = excluded.request_id, submitted_at = now(),
      visibility = least(ballots.visibility, excluded.visibility);
  insert into public.votes (match_id, voter_id, target_id, score)
    select p_match, me.id, (v ->> 'member_id')::uuid, (v ->> 'score')::numeric from jsonb_array_elements(p_votes) v;
  perform private.ping(m.league_id, 'ballot', p_match);
  perform private.finalize_if_complete(p_match);
end $$;

-- Chi ha dato quale voto, solo a pagelle uscite: a votazione aperta non lo sa nessuno, nemmeno chi amministra, che di solito vota anche lui.
-- Conta gli stessi voti della media: quelli ricevuti da chi risulta in campo. I voti di chi ha eliminato l'account non hanno piu' un nome.
create function public.get_match_votes(p_match uuid) returns table (voter_id uuid, target_id uuid, score numeric)
language plpgsql stable security definer set search_path = '' as $$
declare m public.matches; me public.league_members;
begin
  select * into m from public.matches where id = p_match;
  me := private.require_member(m.league_id);
  if m.status <> 'closed' then perform private.fail('voting_open', 'I voti si vedono quando escono le pagelle.'); end if;
  if me.role <> 'admin' and m.vote_visibility <> 'everyone' then
    perform private.fail('not_allowed', 'In questa partita i voti sono anonimi.');
  end if;
  return query
    select v.voter_id, v.target_id, v.score from public.votes v
    join public.ballots b on b.match_id = v.match_id and b.voter_id = v.voter_id
    join public.match_participants p on p.match_id = v.match_id and p.member_id = v.target_id and p.played
    join public.league_members l on l.id = v.voter_id and l.user_id is not null
    where v.match_id = p_match and (b.visibility = 'everyone' or (b.visibility = 'admins' and me.role = 'admin'));
end $$;

revoke execute on function public.submit_ballot(uuid, uuid, jsonb, public.vote_visibility), public.get_match_votes(uuid) from public, anon;
grant execute on function public.submit_ballot(uuid, uuid, jsonb, public.vote_visibility), public.get_match_votes(uuid) to authenticated;

-- Il cambio di regola resta nel registro, che vedono tutti.
create function private.log_vote_visibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.audit(new.id, null, (select id from public.league_members where league_id = new.id and user_id = auth.uid()),
    'vote_visibility', jsonb_build_object('to', new.vote_visibility));
  return new;
end $$;
create trigger league_vote_visibility after update of vote_visibility on public.leagues for each row
  when (old.vote_visibility is distinct from new.vote_visibility) execute function private.log_vote_visibility();
revoke execute on function private.fix_vote_visibility(), private.log_vote_visibility() from public;
