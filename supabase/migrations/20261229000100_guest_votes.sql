-- Le partite caricate a mano hanno schede di giocatori ancora ospiti: i loro voti si vedono con il nome, come gli altri.
-- Chi ha eliminato l'account («Ex giocatore») resta senza nome, come prima.
create or replace function public.get_match_votes(p_match uuid) returns table (voter_id uuid, target_id uuid, score numeric)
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
    join public.league_members l on l.id = v.voter_id and (l.user_id is not null or l.guest_name is distinct from 'Ex giocatore')
    where v.match_id = p_match and (b.visibility = 'everyone' or (b.visibility = 'admins' and me.role = 'admin'));
end $$;
