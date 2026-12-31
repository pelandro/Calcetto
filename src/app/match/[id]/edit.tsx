import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { MatchFormView } from '@/components/match/MatchFormView';
import { api, useAction, type MatchForm } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import { OPPONENT } from '@/domain/lineup';
import { rivalNames } from '@/domain/opponents';
import { venuesOf } from '@/domain/venues';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { ToggleRow } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field } from '@/ui/Field';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function EditMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, canGovern } = useCurrentLeague();
  const { matches } = useLeagueData();
  const venues = useMemo(() => venuesOf(matches), [matches]);
  const rivals = useMemo(() => rivalNames(matches), [matches]);
  const query = useMatch(id);
  const { data } = query;
  const toast = useToast();
  const [whole, setWhole] = useState(false);
  const [stop, setStop] = useState(false);
  const [reason, setReason] = useState('');

  const leave = useRef<() => void>(undefined);
  const save = useAction((version: number, f: MatchForm) => api.updateMatch(id, version, f, whole), {
    leagueId: league.id,
    onSuccess: () => { toast('Partita modificata'); leave.current?.(); router.back(); },
  });
  const cancel = useAction(() => api.cancelMatch(id, reason, stop), {
    leagueId: league.id,
    onSuccess: () => { toast('Partita annullata'); leave.current?.(); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });

  const remove = useAction(() => api.deleteMatch(id, stop), {
    leagueId: league.id,
    onSuccess: () => { toast('Partita eliminata'); leave.current?.(); router.dismissTo('/matches'); },
    onError: (e) => toast(e.message, 'error'),
  });

  if (!data) return <Screen loading><Loading of={query}><Skeleton height={400} /></Loading></Screen>;
  const m = data.match;
  const open = m.status === 'scheduled';
  const played = m.score_a !== null;
  // la scelta sulle ripetizioni vale sia annullando sia eliminando: la conferma la ripete
  const series = !m.series_id || !open ? '' : stop ? ' Si fermano anche le ripetizioni.' : ' Le prossime ripetizioni restano in calendario.';
  return (
    <Screen>
      <MatchFormView
        initial={{ starts_at: new Date(m.starts_at).toISOString(), duration: m.duration_min, venue: m.venue, address: m.address ?? '', max_players: m.max_players, notes: m.notes ?? '', fee_cents: m.fee_cents, opponent: m.internal || m.team_b_name === OPPONENT ? '' : m.team_b_name, internal: !!m.internal }}
        venues={venues}
        rivals={rivals}
        leaveRef={leave}
        submitLabel="Salva modifiche"
        played={played}
        busy={save.busy}
        error={save.error?.message}
        onSubmit={(f) => save.run(m.version, f)}
        extra={m.series_id && open ? <Group><ToggleRow title="Cambia anche le prossime" subtitle="Vale per tutte le ripetizioni future, anche se cambi giorno o ora." value={whole} onChange={setWhole} /></Group> : undefined}
      />
      {open && !m.date_options?.length && (
        <Group><Row testID="open-poll" icon="calendarPlus" title="Metti la data ai voti" subtitle="Proponi più date e vedi chi può" onPress={() => router.push(`/match/${id}/dates`)} /></Group>
      )}
      {open && <Section title="Se salta">
        <Text tone="dim">Annullandola resta in calendario con il motivo, e si può ripristinare.</Text>
        <Field label="Motivo" testID="cancel-reason" value={reason} onChangeText={setReason} maxLength={160} placeholder="Facoltativo, lo leggono tutti" />
        {m.series_id && <Group><ToggleRow title="Ferma anche le ripetizioni" value={stop} onChange={setStop} /></Group>}
        <Button
          testID="cancel-match"
          kind="secondary"
          title="Annulla la partita"
          busy={cancel.busy}
          onPress={() => confirm('Annullare la partita?', `Avviso subito tutti. Puoi ripristinarla quando vuoi.${series}`, 'Annulla la partita', () => cancel.run())}
        />
      </Section>}
      {(!played || canGovern) && (
        <Section title="Registrata per sbaglio?">
          <Text tone="dim">{played ? 'Eliminandola spariscono presenze, gol e voti, e gli Overall si ricalcolano. Resta scritto solo nel registro della lega.' : 'Eliminandola sparisce dal calendario, con tutte le risposte.'}</Text>
          <Button
            testID="delete-match"
            kind="remove"
            title="Elimina la partita"
            busy={remove.busy}
            onPress={() => confirm('Eliminare la partita?', `${played ? `${m.team_a_name} ${m.score_a}-${m.score_b} ${m.team_b_name}: spariscono` : 'Spariscono'} tutti i suoi dati. Non si può tornare indietro.${series}`, 'Elimina', () => remove.run())}
          />
        </Section>
      )}
    </Screen>
  );
}
