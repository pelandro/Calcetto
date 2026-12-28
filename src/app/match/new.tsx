import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { MatchFormView } from '@/components/match/MatchFormView';
import { api, newId, useAction, type MatchForm } from '@/data/actions';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Segmented } from '@/ui/controls';
import { Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function NewMatch() {
  const { league } = useCurrentLeague();
  const { matches } = useLeagueData();
  const toast = useToast();
  // l'identificativo nasce qui: se l'invio viene ripetuto la partita resta una sola
  const id = useRef(newId());
  const [repeat, setRepeat] = useState('0');

  const initial = useMemo<MatchForm>(() => suggest(matches), [matches]);
  const venues = useMemo(() => [...new Map(matches.map((m) => [m.venue, { venue: m.venue, address: m.address ?? '' }])).values()], [matches]);
  const create = useAction((f: MatchForm) => api.createMatch(id.current, league.id, f, Number(repeat) || null), {
    leagueId: league.id,
    onSuccess: () => {
      toast('Convocazione inviata');
      router.replace(`/match/${id.current}`);
    },
  });

  return (
    <Screen>
      <MatchFormView
        initial={initial}
        venues={venues}
        submitLabel="Convoca"
        busy={create.busy}
        error={create.error?.message}
        onSubmit={create.run}
        extra={
          <Labeled label="Si ripete" hint={repeat === '0' ? undefined : 'La convocazione successiva parte da sola una settimana prima.'}>
            <Segmented value={repeat} onChange={setRepeat} options={[{ value: '0', label: 'No' }, { value: '1', label: 'Ogni settimana' }, { value: '2', label: 'Ogni due' }]} />
          </Labeled>
        }
      />
    </Screen>
  );
}

/** Parte dall'ultima partita: stesso campo, stessi posti, stessa quota, stesso giorno della settimana prossima. */
function suggest(matches: { starts_at: string; duration_min: number; venue: string; address: string | null; max_players: number; fee_cents: number | null }[]): MatchForm {
  const last = matches[0];
  const d = last ? new Date(last.starts_at) : new Date();
  if (!last) d.setHours(21, 0, 0, 0);
  do d.setDate(d.getDate() + (last ? 7 : 1)); while (d.getTime() < Date.now());
  return { starts_at: d.toISOString(), duration: last?.duration_min ?? 60, venue: last?.venue ?? '', address: last?.address ?? '', max_players: last?.max_players ?? 10, notes: '', fee_cents: last?.fee_cents ?? null };
}

