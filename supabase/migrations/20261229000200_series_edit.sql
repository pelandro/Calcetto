-- «Cambia anche le prossime» deve cambiare anche le note e le formazioni delle partite gia' in calendario:
-- prima restavano quelle vecchie, con posti in campo pensati per un altro numero di giocatori.

create or replace function public.update_match(p_match uuid, p_version integer, p_starts_at timestamp with time zone, p_duration integer, p_venue text, p_address text, p_max_players integer, p_notes text, p_whole_series boolean DEFAULT false, p_fee_cents integer DEFAULT NULL::integer, p_opponent text DEFAULT NULL::text, p_internal boolean DEFAULT NULL::boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  m public.matches := private.lock_match(p_match); me public.league_members; tz text; loc timestamp; shift int;
  changes text[] := '{}'; before uuid[]; x record; rival text; ours text; inside boolean; same_size boolean; moved boolean;
begin
  me := private.require_member(m.league_id, 'organizer');
  perform private.check_version(m, p_version);
  if m.status = 'cancelled' then perform private.fail('bad_state', 'La partita è annullata: ripristinala, poi modificala.'); end if;
  moved := m.starts_at <> p_starts_at;
  if moved then
    perform private.check_date(p_starts_at);
    if m.status <> 'scheduled' and p_starts_at > now() then
      perform private.fail('bad_date', 'Questa partita ha già un risultato: la data non può essere nel futuro.');
    end if;
  end if;
  select timezone into tz from public.leagues where id = m.league_id;
  loc := p_starts_at at time zone tz;
  inside := coalesce(p_internal, m.internal);
  -- i nomi delle squadre si cambiano solo passando da fuori a dentro o viceversa, e l'avversario quando lo si manda
  ours := case when inside = m.internal then m.team_a_name when inside then 'Chiari' else 'Noi' end;
  rival := case
    when inside then case when m.internal then m.team_b_name else 'Scuri' end
    when p_opponent is null then case when m.internal then 'Avversari' else m.team_b_name end
    else coalesce(nullif(btrim(p_opponent), ''), 'Avversari') end;
  same_size := ceil(m.max_players / 2.0) = ceil(p_max_players / 2.0);
  if moved then changes := changes || ('ora è ' || private.it_when(p_starts_at, tz)); end if;
  if m.venue <> btrim(p_venue) or m.address is distinct from nullif(btrim(p_address), '') then changes := changes || ('si gioca a ' || btrim(p_venue)); end if;
  if m.max_players <> p_max_players then changes := changes || private.versus(p_max_players); end if;
  if inside and not m.internal then changes := changes || 'si gioca fra di noi'::text;
  elsif not inside and (m.internal or m.team_b_name <> rival) then changes := changes || ('si gioca contro ' || rival); end if;
  if m.fee_cents is distinct from p_fee_cents then
    changes := changes || case when p_fee_cents is null then 'senza quota' else 'quota ' || private.euro(p_fee_cents) || ' a testa' end;
  end if;
  before := private.in_squad(p_match);
  update public.matches set starts_at = p_starts_at, duration_min = p_duration, venue = btrim(p_venue),
    address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents,
    internal = inside, team_a_name = ours, team_b_name = rival,
    -- il modulo vale per quel numero di giocatori: cambiandolo la formazione si rifa'
    formation = case when same_size then formation end,
    formation_b = case when same_size and inside then formation_b end,
    -- scrivere una data a mano chiude il sondaggio
    date_options = case when moved then null else date_options end
    where id = p_match;
  if moved then delete from public.date_votes where match_id = p_match; end if;
  if m.internal and not inside then
    update public.match_participants set spot = null where match_id = p_match and team = 'B' and spot is not null;
  end if;
  if m.status = 'scheduled' then
    if not same_size then
      update public.match_participants set spot = null where match_id = p_match and spot is not null;
    end if;
    perform private.squad_changed(p_match, before, null, null, me.id);
  elsif m.status = 'closed' and moved then
    -- l'Overall dipende dall'ordine delle partite
    perform private.refresh_after_change(p_match);
  end if;
  if p_whole_series and m.series_id is not null and m.status = 'scheduled' then
    update public.match_series set
      -- la data di questa partita diventa il nuovo punto di partenza; +intervallo per non rigenerarla
      first_date = loc::date + interval_weeks * 7, local_time = loc::time, duration_min = p_duration, venue = btrim(p_venue),
      address = nullif(btrim(p_address), ''), max_players = p_max_players, notes = nullif(btrim(p_notes), ''), fee_cents = p_fee_cents, internal = inside
      where id = m.series_id;
    -- quella della settimana dopo puo' essere gia' in calendario: si sposta insieme, tenendo le risposte arrivate
    shift := loc::date - (m.starts_at at time zone tz)::date;
    for x in select id, max_players, internal from public.matches where series_id = m.series_id and id <> p_match and status = 'scheduled'
      and starts_at > m.starts_at and starts_at > now() and abs(shift) < 7 order by starts_at for update
    loop
      before := private.in_squad(x.id);
      update public.matches y set
        occurrence_date = y.occurrence_date + shift,
        starts_at = ((y.starts_at at time zone tz)::date + shift + loc::time) at time zone tz,
        duration_min = p_duration, venue = btrim(p_venue), address = nullif(btrim(p_address), ''), max_players = p_max_players, fee_cents = p_fee_cents,
        notes = nullif(btrim(p_notes), ''), internal = inside,
        -- come sulla partita che si sta modificando: con un altro numero di giocatori la formazione si rifa'
        formation = case when ceil(y.max_players / 2.0) = ceil(p_max_players / 2.0) then y.formation end,
        formation_b = case when ceil(y.max_players / 2.0) = ceil(p_max_players / 2.0) and inside then y.formation_b end,
        team_a_name = case when inside = y.internal then y.team_a_name when inside then 'Chiari' else 'Noi' end,
        team_b_name = case when inside = y.internal then y.team_b_name when inside then 'Scuri' else 'Avversari' end
        where y.id = x.id;
      if ceil(x.max_players / 2.0) <> ceil(p_max_players / 2.0) then
        update public.match_participants set spot = null where match_id = x.id and spot is not null;
      elsif x.internal and not inside then
        update public.match_participants set spot = null where match_id = x.id and team = 'B' and spot is not null;
      end if;
      perform private.squad_changed(x.id, before, null, null, me.id);
    end loop;
  end if;
  perform private.audit(m.league_id, p_match, me.id, 'match_updated', jsonb_build_object('changes', to_jsonb(changes)));
  if array_length(changes, 1) > 0 and m.status = 'scheduled' and p_starts_at > now() then
    perform private.notify(private.active_members(m.league_id, me.id), p_match, m.league_id, 'match_updated', 'Partita modificata',
      upper(left(array_to_string(changes, ', '), 1)) || substr(array_to_string(changes, ', '), 2) || '.');
  end if;
  perform private.ping(m.league_id, 'matches', p_match);
end $$;
