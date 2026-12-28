-- Operazioni su leghe, tesserati, stagioni e account.

create function public.create_league(p_name text, p_season_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  if auth.uid() is null then perform private.fail('not_authenticated', 'Accedi per continuare.'); end if;
  insert into public.leagues (name, invite_code) values (btrim(p_name), private.new_code()) returning id into l;
  insert into public.league_members (league_id, user_id, role) values (l, auth.uid(), 'admin');
  insert into public.seasons (league_id, name) values (l, btrim(p_season_name));
  return l;
end $$;

create function private.normalize_code(p text) returns text language sql immutable as $$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
$$;

create function public.preview_invite(p_code text)
returns table (league_name text, members int, guest_name text, already_member boolean)
language plpgsql stable security definer set search_path = '' as $$
declare c text := private.normalize_code(p_code);
begin
  if auth.uid() is null then perform private.fail('not_authenticated', 'Accedi per continuare.'); end if;
  return query
    select l.name, (select count(*)::int from public.league_members x where x.league_id = l.id and x.status = 'active'),
      m.guest_name, exists (select 1 from public.league_members y where y.league_id = l.id and y.user_id = auth.uid() and y.status = 'active')
    from public.leagues l
    left join public.guest_claims g on g.league_id = l.id and g.code = c
    left join public.league_members m on m.id = g.member_id
    where l.invite_code = c or g.code is not null;
  if not found then perform private.fail('bad_code', 'Codice non valido o scaduto. Chiedine uno nuovo a chi ti ha invitato.'); end if;
end $$;

create function public.join_league(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c text := private.normalize_code(p_code);
  l uuid; g public.guest_claims; mine public.league_members;
begin
  if auth.uid() is null then perform private.fail('not_authenticated', 'Accedi per continuare.'); end if;
  select * into g from public.guest_claims where code = c for update;
  l := g.league_id;
  if l is null then select id into l from public.leagues where invite_code = c; end if;
  if l is null then perform private.fail('bad_code', 'Codice non valido o scaduto. Chiedine uno nuovo a chi ti ha invitato.'); end if;

  select * into mine from public.league_members where league_id = l and user_id = auth.uid() for update;
  if mine.status = 'removed' then
    perform private.fail('removed', 'Un amministratore ti ha rimosso da questa lega. Solo un amministratore può riammetterti.');
  end if;

  if g.member_id is not null then
    -- prende possesso del profilo ospite, con tutto il suo storico
    if mine.id is not null then
      if exists (select 1 from public.match_participants where member_id = mine.id) then
        perform private.fail('has_history', 'Hai già partite con il tuo profilo in questa lega: non si può unire a quello dell''ospite.');
      end if;
      if mine.role = 'admin' then
        perform private.fail('is_admin', 'Sei amministratore di questa lega: non puoi prendere il posto di un ospite.');
      end if;
      delete from public.league_members where id = mine.id;
    end if;
    update public.league_members set user_id = auth.uid(), status = 'active', ended_at = null, joined_at = now() where id = g.member_id;
    delete from public.guest_claims where member_id = g.member_id;
  elsif mine.id is null then
    insert into public.league_members (league_id, user_id) values (l, auth.uid());
  elsif mine.status = 'left' then
    update public.league_members set status = 'active', role = 'member', ended_at = null, joined_at = now() where id = mine.id;
  end if;
  perform private.ping(l, 'members');
  return l;
end $$;

-- Impedisce di lasciare una lega senza amministratori.
create function private.ensure_other_admin(p_league uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.leagues where id = p_league for update;
  if not exists (select 1 from public.league_members
    where league_id = p_league and id <> p_member and role = 'admin' and status = 'active') then
    perform private.fail('last_admin', 'Serve almeno un altro amministratore. Nominane uno prima di continuare.');
  end if;
end $$;

-- Chi esce libera i posti nelle partite ancora da giocare.
create function private.drop_from_upcoming(p_member uuid) returns void
language sql security definer set search_path = '' as $$
  update public.match_participants p set response = 'out', going_since = null, team = null, responded_at = now()
  from public.matches m where m.id = p.match_id and m.status = 'scheduled' and p.member_id = p_member
$$;

create function public.leave_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league);
begin
  if me.role = 'admin' then perform private.ensure_other_admin(p_league, me.id); end if;
  perform private.drop_from_upcoming(me.id);
  update public.league_members set status = 'left', role = 'member', ended_at = now() where id = me.id;
  perform private.audit(p_league, null, me.id, 'member_left');
  perform private.ping(p_league, 'members');
end $$;

create function public.set_member_role(p_member uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'admin');
  if t.user_id is null then perform private.fail('guest', 'Un ospite senza account non può avere permessi.'); end if;
  if t.role = 'admin' and p_role <> 'admin' then perform private.ensure_other_admin(t.league_id, t.id); end if;
  update public.league_members set role = p_role where id = p_member;
  perform private.audit(t.league_id, null, me.id, 'role_changed', jsonb_build_object('member_id', p_member, 'from', t.role, 'to', p_role));
  perform private.ping(t.league_id, 'members');
end $$;

create function public.set_member_active(p_member uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'admin');
  if t.id = me.id then perform private.fail('self', 'Per uscire usa «Lascia la lega».'); end if;
  if p_active then
    update public.league_members set status = 'active', ended_at = null where id = p_member;
  else
    perform private.drop_from_upcoming(p_member);
    update public.league_members set status = 'removed', role = 'member', ended_at = now() where id = p_member;
    delete from public.guest_claims where member_id = p_member;
  end if;
  perform private.audit(t.league_id, null, me.id, case when p_active then 'member_restored' else 'member_removed' end,
    jsonb_build_object('member_id', p_member));
  perform private.ping(t.league_id, 'members');
end $$;

create function public.save_guest(p_league uuid, p_member uuid, p_name text, p_role public.player_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league, 'organizer'); r uuid;
begin
  if coalesce(char_length(btrim(p_name)), 0) not between 1 and 24 then
    perform private.fail('bad_name', 'Il nome deve avere da 1 a 24 caratteri.');
  end if;
  if p_member is null then
    insert into public.league_members (league_id, guest_name, guest_role) values (p_league, btrim(p_name), p_role) returning id into r;
  else
    update public.league_members set guest_name = btrim(p_name), guest_role = p_role
      where id = p_member and league_id = p_league and user_id is null returning id into r;
    if r is null then perform private.fail('not_guest', 'Questo giocatore ha un account: può cambiare i dati solo lui.'); end if;
  end if;
  perform private.ping(p_league, 'members');
  return r;
end $$;

-- Codice personale con cui un amico reclama il profilo ospite gia' creato per lui.
create function public.create_guest_claim(p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; c text;
begin
  select * into t from public.league_members where id = p_member;
  perform private.require_member(t.league_id, 'admin');
  if t.user_id is not null or t.status <> 'active' then perform private.fail('not_guest', 'Questo profilo non è un ospite attivo.'); end if;
  select code into c from public.guest_claims where member_id = p_member;
  if c is null then
    c := private.new_code();
    insert into public.guest_claims (member_id, league_id, code) values (p_member, t.league_id, c);
  end if;
  return c;
end $$;

create function public.regenerate_invite_code(p_league uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code();
begin
  perform private.require_member(p_league, 'admin');
  update public.leagues set invite_code = c where id = p_league;
  perform private.ping(p_league, 'league');
  return c;
end $$;

create function public.delete_league(p_league uuid, p_confirm_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_member(p_league, 'admin');
  if not exists (select 1 from public.leagues where id = p_league and lower(btrim(name)) = lower(btrim(p_confirm_name))) then
    perform private.fail('bad_confirm', 'Il nome non corrisponde: la lega non è stata eliminata.');
  end if;
  delete from public.leagues where id = p_league;
end $$;

-- Archivia la stagione, assegna i premi e ne apre subito un'altra.
create function public.close_season(p_season uuid, p_new_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.seasons; me public.league_members; n uuid;
begin
  select * into s from public.seasons where id = p_season for update;
  me := private.require_member(s.league_id, 'admin');
  if s.status = 'archived' then perform private.fail('already_closed', 'Questa stagione è già archiviata.'); end if;
  if exists (select 1 from public.matches where season_id = p_season and status = 'voting') then
    perform private.fail('voting_open', 'C''è una votazione ancora aperta. Chiudila prima di archiviare la stagione.');
  end if;
  update public.seasons set status = 'archived', ended_at = now() where id = p_season;
  perform private.store_awards(p_season);
  insert into public.seasons (league_id, name) values (s.league_id, btrim(p_new_name)) returning id into n;
  update public.matches set season_id = n where season_id = p_season and status = 'scheduled';
  perform private.audit(s.league_id, null, me.id, 'season_closed', jsonb_build_object('season', s.name, 'new_season', btrim(p_new_name)));
  perform private.notify(private.active_members(s.league_id, me.id), null, s.league_id, 'season_closed',
    'Stagione conclusa', s.name || ' è in archivio: guarda i premi. Ora si gioca per ' || btrim(p_new_name) || '.');
  perform private.ping(s.league_id, 'season');
  return n;
end $$;

create function public.rename_season(p_season uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid;
begin
  select league_id into l from public.seasons where id = p_season;
  perform private.require_member(l, 'admin');
  update public.seasons set name = btrim(p_name) where id = p_season;
  perform private.ping(l, 'season');
end $$;

-- Elimina account, profilo, voti espressi in forma nominativa, token e notifiche.
-- Le partite giocate restano agli altri con la dicitura "Ex giocatore".
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('not_authenticated', 'Accedi per continuare.'); end if;
  delete from auth.users where id = auth.uid();
end $$;
