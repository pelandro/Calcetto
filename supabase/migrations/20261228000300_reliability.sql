-- Correzioni nate dalla revisione del progetto.
-- * correggere una formazione non cancella piu' i voti, e non permette di dedurne uno
-- * chi esce dalla lega, viene rimosso o elimina l'account libera il posto avvisando chi entra e chi organizza,
--   e non tiene aperta una votazione che aspettava solo lui
-- * chi organizza viene avvisato quando manca il risultato
-- * cambiando i posti, chi entra e chi resta fuori lo viene a sapere
-- * le squadre avvisano solo chi cambia
-- * un ospite si puo' unire a chi si e' gia' iscritto
-- * date assurde rifiutate, stagione non archiviabile con risultati mancanti, ricalcolo dell'Overall piu' leggero

create or replace function private.push_allowed(p_user uuid, p_kind public.notification_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'match_created' then match_new
    when p_kind in ('match_updated', 'match_cancelled', 'waitlist_promoted', 'player_dropped', 'teams_published') then match_changes
    when p_kind in ('rsvp_reminder', 'match_reminder', 'result_reminder') then reminders
    when p_kind in ('voting_open', 'voting_reminder') then voting
    when p_kind = 'role_changed' then true
    else results end
  from public.notification_prefs where user_id = p_user
$$;

create function private.euro(p_cents int) returns text language sql immutable set search_path = '' as $$
  select case when p_cents % 100 = 0 then (p_cents / 100)::text else replace(to_char(p_cents / 100.0, 'FM9990.00'), '.', ',') end || ' €'
$$;

-- ---------------------------------------------------------------- Overall

-- Stessi conti di prima. Le somme si arrotondano a 20 decimali: senza, ogni partita allungava i numeri
-- fino a mille cifre. E si riscrivono solo le righe cambiate davvero.
create or replace function private.recompute_overalls(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  decay constant numeric := power(0.5::numeric, 1.0 / 12);
  r record;
  cur_member uuid; cur_season uuid;
  s numeric; w numeric; ss numeric; sw numeric;
  before numeric; after numeric; season_after numeric;
begin
  for r in
    select mr.match_id, mr.member_id, mr.rating, mr.overall_before, mr.overall_after, mr.season_overall_after, m.season_id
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
      s := round(s * decay, 20) + r.rating;   w := round(w * decay, 20) + 1;
      ss := round(ss * decay, 20) + r.rating; sw := round(sw * decay, 20) + 1;
      after := private.to_overall(s / w);
    end if;
    season_after := case when sw > 0 then private.to_overall(ss / sw) end;
    if (r.overall_before, r.overall_after, r.season_overall_after) is distinct from (before, after, season_after) then
      update public.match_ratings set overall_before = before, overall_after = after, season_overall_after = season_after
        where match_id = r.match_id and member_id = r.member_id;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- posti e lista d'attesa

-- Da chiamare dopo ogni cambiamento dei posti, con chi era dentro prima. Un solo punto per tutti i casi:
-- risposta, uscita dalla lega, account eliminato, capienza modificata.
-- p_gone: chi si e' ritirato. p_name: come chiamarlo. p_actor: chi ha fatto l'operazione, che lo sa gia'.
create function private.squad_changed(p_match uuid, p_before uuid[], p_gone uuid default null, p_name text default null, p_actor uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; tz text; after uuid[]; entered uuid[]; waiting uuid[];
begin
  select * into m from public.matches where id = p_match;
  after := private.in_squad(p_match);
  -- chi non ha piu' il posto non puo' restare in una squadra
  update public.match_participants set team = null, played_role = null
    where match_id = p_match and team is not null and not played and member_id <> all (after);
  if m.status <> 'scheduled' or m.starts_at <= now() then return; end if;
  select timezone into tz from public.leagues where id = m.league_id;

  select array_agg(x) into entered from unnest(after) x where x <> all (p_before) and x is distinct from p_gone and (p_gone is not null or x is distinct from p_actor);
  if entered is not null then
    perform private.notify(entered, p_match, m.league_id, 'waitlist_promoted', 'Sei dentro!',
      'Si è liberato un posto per ' || private.it_when(m.starts_at, tz) || '.');
  end if;

  select array_agg(p.member_id) into waiting from public.match_participants p
    where p.match_id = p_match and p.response = 'going' and p.member_id = any (p_before) and p.member_id <> all (after)
      and p.member_id is distinct from p_gone and p.member_id is distinct from p_actor;
  if waiting is not null then
    perform private.notify(waiting, p_match, m.league_id, 'match_updated', 'Sei in lista d''attesa',
      'I posti per ' || private.it_when(m.starts_at, tz) || ' ora sono ' || m.max_players || '. Se se ne libera uno entri da solo e ti avvisiamo.');
  end if;

  if p_gone = any (p_before) and p_gone <> all (after) and m.starts_at < now() + interval '48 hours' then
    perform private.notify(private.managers(m.league_id, p_actor), p_match, m.league_id, 'player_dropped',
      coalesce(p_name, 'Un giocatore') || ' ha dato forfait',
      'Per ' || private.it_when(m.starts_at, tz) || ' siete in ' || cardinality(after) || ' su ' || m.max_players || '.');
  end if;
end $$;

create or replace function public.respond_to_match(p_match uuid, p_response public.rsvp, p_member uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members := private.require_member(m.league_id);
  t public.league_members; old public.match_participants; before uuid[];
begin
  if p_member is not null and p_member <> me.id then
    me := private.require_member(m.league_id, 'organizer');
    select * into t from public.league_members where id = p_member and league_id = m.league_id;
    if t.id is null or t.status <> 'active' then perform private.fail('not_member', 'Questo giocatore non è più nella lega.'); end if;
  else
    t := me;
    if m.starts_at + make_interval(mins => m.duration_min) < now() then
      perform private.fail('too_late', 'La partita è già finita: le presenze le sistema chi inserisce il risultato.');
    end if;
  end if;
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le risposte per questa partita sono chiuse.'); end if;

  select * into old from public.match_participants where match_id = p_match and member_id = t.id;
  if old.response is not distinct from p_response and old.response is not null then return; end if;
  before := private.in_squad(p_match);
  insert into public.match_participants (match_id, member_id, league_id, response, going_since, responded_at)
  values (p_match, t.id, m.league_id, p_response, case when p_response = 'going' then clock_timestamp() end, now())
  on conflict (match_id, member_id) do update set
    response = excluded.response, going_since = excluded.going_since, responded_at = excluded.responded_at,
    team = case when excluded.response = 'going' then match_participants.team end;
  perform private.squad_changed(p_match, before, t.id, (select name from public.members_view where id = t.id), me.id);
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

-- Chi esce libera i posti nelle partite non ancora cominciate. In quelle gia' giocate resta dov'era:
-- il risultato puo' arrivare anche dopo che se n'e' andato.
drop function private.drop_from_upcoming(uuid);
create function private.drop_from_upcoming(p_member uuid, p_name text default null, p_actor uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; before uuid[];
begin
  for r in
    select m.id, m.league_id from public.matches m join public.match_participants p on p.match_id = m.id
    where p.member_id = p_member and p.response in ('going', 'maybe') and m.status = 'scheduled' and m.starts_at > now()
    order by m.id for update of m
  loop
    before := private.in_squad(r.id);
    update public.match_participants set response = 'out', going_since = null, team = null, responded_at = now()
      where match_id = r.id and member_id = p_member;
    perform private.squad_changed(r.id, before, p_member, p_name, p_actor);
    perform private.ping(r.league_id, 'roster', r.id);
  end loop;
end $$;

-- Le votazioni che aspettavano solo chi se n'e' andato si chiudono subito.
create function private.release_votings(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select m.id from public.matches m join public.match_participants p on p.match_id = m.id
    where p.member_id = p_member and p.played and m.status = 'voting' order by m.id for update of m
  loop
    perform private.finalize_if_complete(r.id);
  end loop;
end $$;

create or replace function public.leave_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league);
begin
  if me.role = 'admin' then perform private.ensure_other_admin(p_league, me.id); end if;
  perform private.drop_from_upcoming(me.id, (select name from public.members_view where id = me.id), me.id);
  update public.league_members set status = 'left', role = 'member', ended_at = now() where id = me.id;
  perform private.release_votings(me.id);
  perform private.audit(p_league, null, me.id, 'member_left');
  perform private.ping(p_league, 'members');
end $$;

create or replace function public.set_member_active(p_member uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.league_members; me public.league_members;
begin
  select * into t from public.league_members where id = p_member;
  me := private.require_member(t.league_id, 'admin');
  if t.id = me.id then perform private.fail('self', 'Per uscire usa «Lascia la lega».'); end if;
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
  if t.role = p_role then return; end if;
  if t.role = 'admin' and p_role <> 'admin' then perform private.ensure_other_admin(t.league_id, t.id); end if;
  update public.league_members set role = p_role where id = p_member;
  perform private.audit(t.league_id, null, me.id, 'role_changed', jsonb_build_object('member_id', p_member, 'from', t.role, 'to', p_role));
  -- solo se riceve qualcosa in piu': l'enum e' ordinato dal ruolo piu' alto
  if p_role < t.role and p_member <> me.id then
    perform private.notify(array[p_member], null, t.league_id, 'role_changed',
      case p_role when 'admin' then 'Ora amministri la lega' else 'Ora organizzi anche tu' end,
      case p_role when 'admin' then 'Puoi gestire giocatori, permessi, stagioni e votazioni.' else 'Puoi creare partite, fare le squadre e registrare i risultati.' end);
  end if;
  perform private.ping(t.league_id, 'members');
end $$;

-- Cancellazione account: lo storico resta, la persona sparisce e il suo posto si libera.
create or replace function private.detach_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record; heir uuid; heir_role public.member_role;
begin
  for m in select * from public.league_members where user_id = old.id loop
    if m.role = 'admin' and m.status = 'active' and not exists (
      select 1 from public.league_members
      where league_id = m.league_id and id <> m.id and role = 'admin' and status = 'active'
    ) then
      heir := null;
      select id, role into heir, heir_role from public.league_members
      where league_id = m.league_id and id <> m.id and user_id is not null and status = 'active'
      order by role, joined_at limit 1;
      if heir is null then
        delete from public.leagues where id = m.league_id;
        continue;
      end if;
      update public.league_members set role = 'admin' where id = heir;
      perform private.audit(m.league_id, null, null, 'role_changed', jsonb_build_object('member_id', heir, 'from', heir_role, 'to', 'admin'));
      perform private.notify(array[heir], null, m.league_id, 'role_changed', 'Ora amministri la lega',
        'Chi la amministrava ha eliminato l''account: la gestione passa a te.');
    end if;
    update public.league_members
      set user_id = null, role = 'member', status = 'left', ended_at = coalesce(ended_at, now()),
          guest_name = 'Ex giocatore', guest_role = coalesce(guest_role, old.primary_role)
      where id = m.id;
    if m.status = 'active' then
      perform private.drop_from_upcoming(m.id);
      perform private.release_votings(m.id);
    end if;
    perform private.ping(m.league_id, 'members');
  end loop;
  return old;
end $$;

-- ---------------------------------------------------------------- ospiti

-- Sposta tutto cio' che e' di p_from su p_into e lo elimina. Si ferma se hanno giocato la stessa partita:
-- in quel caso sono davvero due persone, o un errore da correggere nel risultato.
create function private.merge_members(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l uuid; tz text; r record; seasons uuid[]; before uuid[]; clash timestamptz;
begin
  select m.league_id, le.timezone into l, tz from public.league_members m join public.leagues le on le.id = m.league_id where m.id = p_from;
  select m.starts_at into clash from public.matches m
    join public.match_participants a on a.match_id = m.id and a.member_id = p_from and a.played
    join public.match_participants b on b.match_id = m.id and b.member_id = p_into and b.played
    order by m.starts_at desc limit 1;
  if clash is not null then
    perform private.fail('same_match', 'Nella partita di ' || private.it_when(clash, tz) || ' risultano in campo tutti e due: non si possono unire.');
  end if;

  for r in
    select m.id, m.status, m.season_id, m.starts_at, p.played, p.response, p.going_since, p.responded_at, p.team, p.played_role, p.paid_at,
      q.member_id is not null as has_row, q.response as own_response
    from public.matches m
    join public.match_participants p on p.match_id = m.id and p.member_id = p_from
    left join public.match_participants q on q.match_id = m.id and q.member_id = p_into
    order by m.id for update of m
  loop
    before := private.in_squad(r.id);
    if not r.has_row then
      insert into public.match_participants (match_id, member_id, league_id, response, going_since, responded_at, team, played_role, played, paid_at)
        values (r.id, p_into, l, r.response, r.going_since, r.responded_at, r.team, r.played_role, r.played, r.paid_at);
    elsif r.played then
      -- schede e voti rimasti da una formazione corretta non devono mescolarsi con quelli dell'ospite
      delete from public.ballots where match_id = r.id and voter_id = p_into;
      delete from public.votes where match_id = r.id and target_id = p_into;
      update public.match_participants set team = r.team, played_role = r.played_role, played = true, paid_at = coalesce(paid_at, r.paid_at)
        where match_id = r.id and member_id = p_into;
    elsif r.own_response is null then
      update public.match_participants set response = r.response, going_since = r.going_since, responded_at = r.responded_at, team = coalesce(team, r.team)
        where match_id = r.id and member_id = p_into;
    end if;
    if r.played or not r.has_row then
      insert into public.ballots (match_id, voter_id, request_id, submitted_at)
        select match_id, p_into, request_id, submitted_at from public.ballots where match_id = r.id and voter_id = p_from;
      update public.votes set voter_id = p_into where match_id = r.id and voter_id = p_from;
      update public.votes set target_id = p_into where match_id = r.id and target_id = p_from;
      update public.goals set scorer_id = p_into where match_id = r.id and scorer_id = p_from;
      update public.goals set assist_id = p_into where match_id = r.id and assist_id = p_from;
      update public.match_ratings set member_id = p_into where match_id = r.id and member_id = p_from;
      if r.played then seasons := array_append(seasons, r.season_id); end if;
    end if;
    -- porta via anche schede e voti non spostati
    delete from public.match_participants where match_id = r.id and member_id = p_from;
    if r.status = 'scheduled' then perform private.squad_changed(r.id, before, p_into); end if;
    -- l'ospite non votava: adesso puo' mancare la scheda di chi e' subentrato
    if r.status = 'voting' then perform private.finalize_if_complete(r.id); end if;
  end loop;

  update public.matches set created_by = p_into where created_by = p_from;
  update public.audit_log set actor_id = p_into where actor_id = p_from;
  update public.audit_log set details = jsonb_set(details, '{member_id}', to_jsonb(p_into)) where league_id = l and details ->> 'member_id' = p_from::text;
  delete from public.league_members where id = p_from;
  perform private.recompute_overalls(l);
  perform private.store_awards(s.id) from public.seasons s where s.id = any (seasons) and s.status = 'archived';
  perform private.ping(l, 'results');
end $$;

create or replace function public.join_league(p_code text) returns uuid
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

  if mine.status = 'left' then
    update public.league_members set status = 'active', role = 'member', ended_at = null, joined_at = now() where id = mine.id;
  end if;
  if g.member_id is not null then
    -- prende possesso del profilo ospite, con tutto il suo storico
    if mine.id is not null then
      -- si era gia' iscritto con il codice della lega: lo storico dell'ospite passa al suo profilo
      perform private.merge_members(g.member_id, mine.id);
    else
      update public.league_members set user_id = auth.uid(), status = 'active', ended_at = null, joined_at = now() where id = g.member_id;
      delete from public.guest_claims where member_id = g.member_id;
    end if;
  elsif mine.id is null then
    insert into public.league_members (league_id, user_id) values (l, auth.uid());
  end if;
  perform private.ping(l, 'members');
  return l;
end $$;

-- L'amministratore unisce un ospite a chi nel frattempo si e' iscritto da solo.
create function public.merge_guest(p_guest uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.league_members; t public.league_members; me public.league_members;
begin
  select * into g from public.league_members where id = p_guest;
  me := private.require_member(g.league_id, 'admin');
  -- in fila con le altre operazioni sulla lega
  perform 1 from public.league_members where id in (p_guest, p_member) order by id for update;
  select * into g from public.league_members where id = p_guest;
  select * into t from public.league_members where id = p_member and league_id = g.league_id;
  if g.id is null or g.user_id is not null then perform private.fail('not_guest', 'Questo profilo non è un ospite.'); end if;
  if t.id is null or t.user_id is null or t.status <> 'active' then perform private.fail('not_member', 'Scegli un giocatore iscritto alla lega.'); end if;
  perform private.merge_members(p_guest, p_member);
  perform private.audit(g.league_id, null, me.id, 'guest_merged', jsonb_build_object('member_id', p_member, 'guest', g.guest_name));
  perform private.ping(g.league_id, 'members');
end $$;

-- ---------------------------------------------------------------- partite

create function private.check_date(p_starts_at timestamptz) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_starts_at < now() - interval '30 days' then
    perform private.fail('too_old', 'Puoi registrare partite fino a 30 giorni fa.');
  end if;
  if p_starts_at > now() + interval '1 year' then
    perform private.fail('too_far', 'Manca più di un anno: controlla la data.');
  end if;
end $$;

create or replace function public.create_match(
  p_id uuid, p_league uuid, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_repeat_weeks int default null, p_fee_cents int default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.league_members := private.require_member(p_league, 'organizer'); s uuid; ser uuid; tz text; loc timestamp;
begin
  if exists (select 1 from public.matches where id = p_id and league_id = p_league) then return p_id; end if;
  perform private.check_date(p_starts_at);
  select id into s from public.seasons where league_id = p_league and status = 'active' for share;
  select timezone into tz from public.leagues where id = p_league;
  loc := p_starts_at at time zone tz;
  if p_repeat_weeks is not null then
    insert into public.match_series (league_id, first_date, local_time, interval_weeks, duration_min, venue, address, max_players, notes, fee_cents)
    values (p_league, loc::date, loc::time, p_repeat_weeks, p_duration, btrim(p_venue), nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents)
    returning id into ser;
  end if;
  insert into public.matches (id, league_id, season_id, series_id, occurrence_date, starts_at, duration_min, venue, address, max_players, notes, fee_cents, created_by)
  values (p_id, p_league, s, ser, case when ser is not null then loc::date end, p_starts_at, p_duration, btrim(p_venue),
    nullif(btrim(p_address), ''), p_max_players, nullif(btrim(p_notes), ''), p_fee_cents, me.id);
  if p_starts_at > now() then
    perform private.notify(private.active_members(p_league, me.id), p_id, p_league, 'match_created', 'Si gioca!',
      'Convocazione per ' || private.it_when(p_starts_at, tz) || ', ' || btrim(p_venue) || '. Ci sei?');
  end if;
  perform private.ping(p_league, 'matches', p_id);
  return p_id;
end $$;

create or replace function public.update_match(
  p_match uuid, p_version int, p_starts_at timestamptz, p_duration int, p_venue text, p_address text,
  p_max_players int, p_notes text, p_whole_series boolean default false, p_fee_cents int default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; shift int;
  changes text[] := '{}'; before uuid[]; x record;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Puoi modificare solo una partita ancora da giocare.'); end if;
  if m.starts_at <> p_starts_at then perform private.check_date(p_starts_at); end if;
  select timezone into tz from public.leagues where id = m.league_id;
  loc := p_starts_at at time zone tz;
  if m.starts_at <> p_starts_at then changes := changes || ('ora è ' || private.it_when(p_starts_at, tz)); end if;
  if m.venue <> btrim(p_venue) or m.address is distinct from nullif(btrim(p_address), '') then changes := changes || ('si gioca a ' || btrim(p_venue)); end if;
  if m.max_players <> p_max_players then changes := changes || (p_max_players || ' posti'); end if;
  if m.fee_cents is distinct from p_fee_cents then
    changes := changes || case when p_fee_cents is null then 'senza quota' else 'quota ' || private.euro(p_fee_cents) || ' a testa' end;
  end if;
  before := private.in_squad(p_match);
  update public.matches set starts_at = p_starts_at, duration_min = p_duration, venue = btrim(p_venue),
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents
    where id = p_match;
  perform private.squad_changed(p_match, before, null, null, me.id);
  if p_whole_series and m.series_id is not null then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents
      where id = m.series_id;
    -- quella della settimana dopo puo' essere gia' in calendario: si sposta insieme, tenendo le risposte arrivate
    shift := loc::date - (m.starts_at at time zone tz)::date;
    for x in select id from public.matches where series_id = m.series_id and id <> p_match and status = 'scheduled'
      and starts_at > m.starts_at and starts_at > now() and abs(shift) < 7 order by starts_at for update
    loop
      before := private.in_squad(x.id);
      update public.matches y set
        occurrence_date = y.occurrence_date + shift,
        starts_at = ((y.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
        duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents
        where y.id = x.id;
      perform private.squad_changed(x.id, before, null, null, me.id);
    end loop;
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  if array_length(changes, 1) > 0 and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- p_notify = false: chi organizza sta ancora provando, nessun avviso. Le app vecchie non lo passano.
drop function public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb);
create function public.save_teams(
  p_match uuid, p_version int, p_team_a uuid[], p_team_b uuid[], p_name_a text, p_name_b text, p_roles jsonb default '{}', p_notify boolean default true
) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members; squad uuid[]; was jsonb; side public.team_side; placed uuid[]; moved uuid[];
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status <> 'scheduled' then perform private.fail('bad_state', 'Le squadre si cambiano dal risultato, una volta giocata la partita.'); end if;
  if p_team_a && p_team_b then perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.'); end if;
  squad := private.in_squad(p_match);
  if not (p_team_a || p_team_b) <@ squad then
    perform private.fail('not_going', 'Le presenze sono cambiate: qualcuno in squadra non è più tra i confermati.');
  end if;
  select coalesce(jsonb_object_agg(member_id, team), '{}') into was from public.match_participants where match_id = p_match and team is not null;
  update public.match_participants set
    team = case when member_id = any (p_team_a) then 'A' when member_id = any (p_team_b) then 'B' end::public.team_side,
    played_role = (p_roles ->> member_id::text)::public.player_role
    where match_id = p_match;
  update public.matches set team_a_name = btrim(p_name_a), team_b_name = btrim(p_name_b) where id = p_match;
  if p_notify and m.starts_at > now() then
    -- solo chi entra in una squadra o la cambia: spostarne uno non deve far squillare tutti i telefoni
    foreach side in array array['A', 'B']::public.team_side[] loop
      select array_agg(x) filter (where was ->> x::text is null), array_agg(x) filter (where was ->> x::text <> side::text) into placed, moved
        from unnest(case side when 'A' then p_team_a else p_team_b end) x where x <> me.id;
      if placed is not null then
        perform private.notify(placed, p_match, m.league_id, 'teams_published', 'Squadre fatte',
          'La tua è ' || btrim(case side when 'A' then p_name_a else p_name_b end) || '. Guarda con chi giochi.');
      end if;
      if moved is not null then
        perform private.notify(moved, p_match, m.league_id, 'teams_published', 'Hai cambiato squadra',
          'Ora la tua è ' || btrim(case side when 'A' then p_name_a else p_name_b end) || '. Guarda con chi giochi.');
      end if;
    end loop;
  end if;
  perform private.ping(m.league_id, 'roster', p_match);
end $$;

create or replace function public.set_match_fee(p_match uuid, p_fee_cents int) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches := private.lock_match(p_match); me public.league_members := private.require_member(m.league_id, 'organizer');
begin
  if m.fee_cents is not distinct from p_fee_cents then return; end if;
  update public.matches set fee_cents = p_fee_cents where id = p_match;
  -- dopo la partita la quota si vede nei conti; prima cambia cosa portare al campo
  if m.status = 'scheduled' and m.starts_at > now() and p_fee_cents is not null then
    perform private.notify(array_remove(private.in_squad(p_match), me.id), p_match, m.league_id, 'match_updated', 'Quota della partita',
      private.euro(p_fee_cents) || ' a testa.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;

-- ---------------------------------------------------------------- risultato

-- Come prima, tranne che correggere una formazione non elimina piu' schede e voti.
-- Chi esce dalla formazione non ha pagella, ma i voti che ha dato restano nelle medie: toglierli, con una
-- semplice sottrazione, direbbe a tutti cosa aveva votato. Rimettendolo ritrova tutto.
create or replace function public.save_result(
  p_match uuid, p_version int, p_request uuid, p_score_a int, p_score_b int, p_lineup jsonb, p_goals jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches := private.lock_match(p_match);
  me public.league_members; first_time boolean; hours int; side public.team_side; opp public.team_side;
  g jsonb; i int := 0; scorer_team public.team_side; assist_team public.team_side; old_goals jsonb; was uuid[]; now_in uuid[];
begin
  me := private.require_member(m.league_id, 'organizer');
  if m.last_request_id = p_request then return; end if;
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata.'); end if;
  if m.starts_at > now() then perform private.fail('not_played', 'La partita non è ancora iniziata.'); end if;
  first_time := m.status = 'scheduled';

  if (select count(*) <> count(distinct x ->> 'member_id') from jsonb_array_elements(p_lineup) x) then
    perform private.fail('both_teams', 'Un giocatore non può stare in entrambe le squadre.');
  end if;
  foreach side in array array['A', 'B']::public.team_side[] loop
    if not exists (select 1 from jsonb_array_elements(p_lineup) x where x ->> 'team' = side::text) then
      perform private.fail('empty_team', 'Serve almeno un giocatore per squadra.');
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(p_lineup) x where not exists (
      select 1 from public.league_members l where l.id = (x ->> 'member_id')::uuid and l.league_id = m.league_id)) then
    perform private.fail('not_member', 'Un giocatore in formazione non fa parte della lega.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) - 'id' - 'match_id' order by x.seq), '[]') into old_goals from public.goals x where x.match_id = p_match;
  select coalesce(array_agg(member_id), '{}') into was from public.match_participants where match_id = p_match and played;
  select array_agg((x ->> 'member_id')::uuid) into now_in from jsonb_array_elements(p_lineup) x;
  delete from public.goals where match_id = p_match;
  delete from public.match_ratings where match_id = p_match;
  update public.match_participants set played = false, team = null, played_role = null
    where match_id = p_match and member_id <> all (now_in);
  insert into public.match_participants (match_id, member_id, league_id, team, played_role, played)
    select p_match, l.id, m.league_id, (x ->> 'team')::public.team_side,
      coalesce((x ->> 'role')::public.player_role, pr.primary_role, l.guest_role, 'JOL'), true
    from jsonb_array_elements(p_lineup) x
    join public.league_members l on l.id = (x ->> 'member_id')::uuid
    left join public.profiles pr on pr.id = l.user_id
  on conflict (match_id, member_id) do update set team = excluded.team, played_role = excluded.played_role, played = true;

  for g in select * from jsonb_array_elements(coalesce(p_goals, '[]')) loop
    i := i + 1;
    side := (g ->> 'team')::public.team_side;
    opp := case side when 'A' then 'B' else 'A' end;
    select team into scorer_team from public.match_participants where match_id = p_match and member_id = (g ->> 'scorer_id')::uuid and played;
    select team into assist_team from public.match_participants where match_id = p_match and member_id = (g ->> 'assist_id')::uuid and played;
    if scorer_team is null or scorer_team <> (case when coalesce((g ->> 'own_goal')::boolean, false) then opp else side end) then
      perform private.fail('bad_scorer', 'Un marcatore non gioca nella squadra a cui hai assegnato il gol.');
    end if;
    if (g ->> 'assist_id') is not null and assist_team is distinct from side then
      perform private.fail('bad_assist', 'L''assist deve arrivare da un compagno di squadra.');
    end if;
    insert into public.goals (match_id, seq, team, scorer_id, assist_id, own_goal)
      values (p_match, i, side, (g ->> 'scorer_id')::uuid, (g ->> 'assist_id')::uuid, coalesce((g ->> 'own_goal')::boolean, false));
  end loop;
  if (select count(*) from public.goals where match_id = p_match and team = 'A') > p_score_a
     or (select count(*) from public.goals where match_id = p_match and team = 'B') > p_score_b then
    perform private.fail('too_many_goals', 'Hai inserito più marcatori dei gol segnati.');
  end if;

  select voting_hours into hours from public.leagues where id = m.league_id;
  update public.matches set score_a = p_score_a, score_b = p_score_b, last_request_id = p_request,
    status = case when first_time then 'voting' else m.status end,
    voting_opened_at = case when first_time then now() else voting_opened_at end,
    voting_closes_at = case when first_time then now() + make_interval(hours => hours) else voting_closes_at end
    where id = p_match;

  if first_time then
    perform private.audit(m.league_id, p_match, me.id, 'result_saved', jsonb_build_object('score', p_score_a || '-' || p_score_b));
    perform private.notify(array(select private.eligible_voters(p_match)), p_match, m.league_id, 'voting_open', 'Pagelle da fare',
      m.team_a_name || ' ' || p_score_a || '-' || p_score_b || ' ' || m.team_b_name || '. Vota i tuoi compagni.');
    if not exists (select private.eligible_voters(p_match)) then perform private.finalize_voting(p_match, me.id); end if;
  else
    perform private.audit(m.league_id, p_match, me.id, 'result_corrected', jsonb_build_object(
      'from', m.score_a || '-' || m.score_b, 'to', p_score_a || '-' || p_score_b, 'previous_goals', old_goals,
      'removed', to_jsonb(array(select x from unnest(was) x where x <> all (now_in))),
      'added', to_jsonb(array(select x from unnest(now_in) x where x <> all (was)))));
    if m.status = 'closed' then perform private.refresh_after_change(p_match);
    else perform private.finalize_if_complete(p_match); end if;
  end if;
  perform private.ping(m.league_id, 'results', p_match);
end $$;

-- ---------------------------------------------------------------- stagioni

create or replace function public.close_season(p_season uuid, p_new_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.seasons; me public.league_members; n uuid; pending timestamptz;
begin
  select * into s from public.seasons where id = p_season for update;
  me := private.require_member(s.league_id, 'admin');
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
  perform private.audit(s.league_id, null, me.id, 'season_closed', jsonb_build_object('season', s.name, 'new_season', btrim(p_new_name)));
  perform private.notify(private.active_members(s.league_id, me.id), null, s.league_id, 'season_closed',
    'Stagione conclusa', s.name || ' è in archivio: guarda i premi. Ora si gioca per ' || btrim(p_new_name) || '.');
  perform private.ping(s.league_id, 'season');
  return n;
end $$;

-- ---------------------------------------------------------------- segnali dal vivo

-- Una scheda inviata o una quota segnata cambiano poche cose: con un segnale tutto loro
-- gli altri telefoni non devono rileggere anche classifiche, stagioni e storico.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.submit_ballot'::regproc);
  n := replace(d, 'private.ping(m.league_id, ''voting'', p_match)', 'private.ping(m.league_id, ''ballot'', p_match)');
  if n = d then raise exception 'submit_ballot non riconosciuta'; end if;
  execute n;
  d := pg_get_functiondef('public.set_paid'::regproc);
  n := replace(d, 'private.ping(l, ''matches'', p_match)', 'private.ping(l, ''paid'', p_match)');
  if n = d then raise exception 'set_paid non riconosciuta'; end if;
  execute n;
end $$;

-- ---------------------------------------------------------------- errori dell'app

-- Un registro minimo degli errori capitati sui telefoni, nel nostro stesso database e senza servizi esterni.
-- Si legge solo dal pannello di Supabase; sparisce con l'account e comunque dopo 30 giorni.
create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text not null,
  stack text,
  app text,
  created_at timestamptz not null default now()
);
create index on public.client_errors (user_id, created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

create function public.report_error(p_message text, p_stack text default null, p_app text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  -- un errore che si ripete a ogni schermata non deve riempire il database
  if (select count(*) from public.client_errors where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then return; end if;
  insert into public.client_errors (user_id, message, stack, app)
    values (auth.uid(), left(coalesce(p_message, ''), 500), left(p_stack, 4000), left(p_app, 60));
end $$;

-- ---------------------------------------------------------------- lavori periodici

-- Partita finita e nessun risultato: senza, non partono ne' pagelle ne' statistiche.
create function private.remind_results() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select m.id, m.league_id, m.starts_at, l.timezone, m.starts_at + make_interval(mins => m.duration_min) as ended
    from public.matches m join public.leagues l on l.id = m.league_id
    where m.status = 'scheduled' and m.starts_at between now() - interval '3 days' and now()
      and m.starts_at + make_interval(mins => m.duration_min) <= now()
      -- quelle inserite a cose fatte le sta gia' sistemando chi le ha create
      and m.created_at < m.starts_at
      and exists (select 1 from public.match_participants p where p.match_id = m.id and p.response = 'going')
  loop
    if r.ended > now() - interval '6 hours' then
      perform private.notify(private.managers(r.league_id), r.id, r.league_id, 'result_reminder', 'Com''è finita?',
        'Inserisci il risultato e si aprono le pagelle.', 'result:end:' || r.id);
    end if;
    -- il giorno dopo, a un'ora decente
    if (now() at time zone r.timezone)::date > (r.ended at time zone r.timezone)::date and (now() at time zone r.timezone)::time >= '10:00' then
      perform private.notify(private.managers(r.league_id), r.id, r.league_id, 'result_reminder', 'Manca il risultato',
        'Quello di ' || private.it_when(r.starts_at, r.timezone) || ': senza, nessuno può votare.', 'result:next:' || r.id);
    end if;
  end loop;
end $$;

-- run_jobs resta quella di prima: qui le si aggiungono solo gli ultimi due lavori.
alter function private.run_jobs() rename to run_match_jobs;
create function private.run_jobs() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.run_match_jobs();
  begin
    perform private.remind_results();
  exception when others then raise warning 'promemoria risultati: %', sqlerrm;
  end;
  delete from public.client_errors where created_at < now() - interval '30 days';
end $$;

-- ---------------------------------------------------------------- permessi

do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.save_teams(uuid, int, uuid[], uuid[], text, text, jsonb, boolean)'::regprocedure,
    'public.merge_guest(uuid, uuid)'::regprocedure, 'public.report_error(text, text, text)'::regprocedure] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname in ('euro', 'squad_changed', 'drop_from_upcoming', 'release_votings', 'merge_members', 'check_date', 'remind_results', 'run_jobs') loop
    execute format('revoke execute on function %s from public', f);
  end loop;
end $$;
