import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { MatchFormView } from '@/components/match/MatchFormView';
import { api, useAction, type MatchForm } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import { venuesOf } from '@/domain/venues';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { ToggleRow } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field } from '@/ui/Field';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';

export default function EditMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { matches } = useLeagueData();
  const venues = useMemo(() => venuesOf(matches), [matches]);
  const query = useMatch(id);
  const { data } = query;
  const toast = useToast();
  const [whole, setWhole] = useState(false);
  const [stop, setStop] = useState(false);
  const [reason, setReason] = useState('');

  const save = useAction((version: number, f: MatchForm) => api.updateMatch(id, version, f, whole), {
    leagueId: league.id,
    onSuccess: () => { toast('Partita modificata'); router.back(); },
  });
  const cancel = useAction(() => api.cancelMatch(id, reason, stop), {
    leagueId: league.id,
    onSuccess: () => { toast('Partita annullata'); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });

  if (!data) return <Screen><Loading of={query}><Skeleton height={400} /></Loading></Screen>;
  const m = data.match;
  return (
    <Screen>
      <MatchFormView
        initial={{ starts_at: new Date(m.starts_at).toISOString(), duration: m.duration_min, venue: m.venue, address: m.address ?? '', max_players: m.max_players, notes: m.notes ?? '', fee_cents: m.fee_cents }}
        venues={venues}
        submitLabel="Salva modifiche"
        busy={save.busy}
        error={save.error?.message}
        onSubmit={(f) => save.run(m.version, f)}
        extra={m.series_id ? <Group><ToggleRow title="Cambia anche le prossime" subtitle="Vale per tutte le ripetizioni future." value={whole} onChange={setWhole} /></Group> : undefined}
      />
      <Section title="Annulla la partita">
        <Field label="Motivo" testID="cancel-reason" value={reason} onChangeText={setReason} maxLength={160} placeholder="Facoltativo, lo leggono tutti" />
        {m.series_id && <Group><ToggleRow title="Ferma anche le ripetizioni" value={stop} onChange={setStop} /></Group>}
        <View>
          <Button
            testID="cancel-match"
            kind="danger"
            title="Annulla la partita"
            busy={cancel.busy}
            onPress={() => confirm('Annullare la partita?', 'Avviso subito tutti. Puoi ripristinarla quando vuoi.', 'Annulla la partita', () => cancel.run())}
          />
        </View>
      </Section>
    </Screen>
  );
}
