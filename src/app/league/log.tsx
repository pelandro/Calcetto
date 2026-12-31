import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { auditQuery } from '@/data/queries';
import { ROLE_LABEL } from '@/domain/permissions';
import type { AuditEntry, MemberRole } from '@/domain/types';
import { count, fmtShort, timeAgo } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Row } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Log() {
  const { league } = useCurrentLeague();
  const { name, matches } = useLeagueData();
  const log = useQuery(auditQuery(league.id));
  const { data } = log;
  const now = useNow();

  const describe = (e: AuditEntry): string => {
    const d = e.details as Record<string, string & string[]>;
    const who = d.name ?? name(d.member_id); // il nome c'e' solo se nel frattempo e' stato eliminato
    switch (e.action) {
      case 'match_updated': return d.changes?.length ? `Partita modificata: ${d.changes.join(', ')}` : 'Partita modificata';
      case 'match_cancelled': return `Partita annullata${d.reason ? `: ${d.reason}` : ''}`;
      case 'match_restored': return 'Partita ripristinata';
      case 'match_deleted': return `Eliminata la partita di ${d.when}${d.score ? `, finita ${d.score}` : ''}`;
      case 'result_saved': return `Risultato registrato: ${d.score}`;
      case 'result_corrected': {
        const people = [d.added?.length && `aggiunti ${d.added.map((x) => name(x)).join(', ')}`, d.removed?.length && `tolti ${d.removed.map((x) => name(x)).join(', ')}`].filter(Boolean);
        return `${d.from === d.to ? `Marcatori o formazioni corretti (${d.to})` : `Risultato corretto da ${d.from} a ${d.to}`}${people.length ? `: ${people.join('; ')}` : ''}`;
      }
      case 'voting_closed': return Number(d.ballots) ? `Pagelle pubblicate con ${count(Number(d.ballots), 'scheda', 'schede')}` : 'Votazione chiusa senza pagelle';
      case 'voting_reopened': return d.was === 'closed' ? 'Votazione riaperta' : 'Scadenza della votazione spostata';
      case 'ballot_voided': return `Annullata la scheda di ${who}: ${d.reason}`;
      case 'role_changed': return `${who} ora è ${(ROLE_LABEL[d.to as unknown as MemberRole] ?? String(d.to)).toLowerCase()}`;
      case 'vote_visibility': return String(d.to) === 'everyone' ? 'Voti palesi dalle prossime partite' : 'Voti riservati dalle prossime partite';
      case 'member_removed': return `${who} rimosso dalla lega`;
      case 'member_restored': return `${who} riammesso nella lega`;
      case 'member_left': return 'Ha lasciato la lega';
      case 'guest_merged': return `L'ospite ${d.guest} è diventato ${who}`;
      case 'guest_deleted': return `Eliminato l'ospite ${who}: non aveva mai giocato`;
      case 'season_closed': return `Archiviata la stagione ${d.season}, comincia ${d.new_season}`;
      default: return e.action;
    }
  };

  return (
    <Screen refresh loading={!data}>
      <Text tone="dim">Ogni correzione resta scritta qui e la vedono tutti.</Text>
      {!data ? (
        <Loading of={log}><Skeleton height={300} /></Loading>
      ) : !data.length ? (
        <Empty icon="history" title="Ancora niente" body="Risultati, correzioni e cambi di permessi compariranno qui." />
      ) : (
        <Group>
          {data.map((e) => {
            const m = matches.find((x) => x.id === e.match_id);
            const by = e.actor_id ? name(e.actor_id) : 'Automatico';
            return <Row key={e.id} title={describe(e)} titleLines={3} subtitle={`${by}, ${timeAgo(e.created_at, now)}${m ? `. Partita del ${fmtShort(m.starts_at)}` : typeof e.details.match === 'string' ? `. Partita di ${e.details.match}` : ''}`} onPress={m ? () => router.push(`/match/${m.id}`) : undefined} />;
          })}
        </Group>
      )}
    </Screen>
  );
}
