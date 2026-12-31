import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { MatchFormView } from '@/components/match/MatchFormView';
import { api, newId, useAction, type MatchForm } from '@/data/actions';
import { perSide } from '@/domain/lineup';
import { rivalNames } from '@/domain/opponents';
import { nextFreeWeek, usualMatch } from '@/domain/template';
import type { Match } from '@/domain/types';
import { venuesOf } from '@/domain/venues';
import { useLeagueData } from '@/state/league-data';
import { fmtDay, fmtTime } from '@/lib/format';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Labeled } from '@/ui/Field';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function NewMatch() {
  const { loading, essential } = useLeagueData();
  // il modulo si riempie una volta sola, quando si conosce l'ultima partita
  if (loading) return <Screen loading><Loading of={essential}><Skeleton height={420} /></Loading></Screen>;
  return <Form />;
}

function Form() {
  const { league } = useCurrentLeague();
  const { matches } = useLeagueData();
  const toast = useToast();
  // l'identificativo nasce qui: se l'invio viene ripetuto la partita resta una sola
  const id = useRef(newId());
  const [repeat, setRepeat] = useState('0');

  const [initial] = useState<MatchForm>(() => suggest(matches));
  const venues = useMemo(() => venuesOf(matches), [matches]);
  const rivals = useMemo(() => rivalNames(matches), [matches]);
  // le ripetizioni e il sondaggio sulla data non vanno insieme
  const create = useAction((f: MatchForm) => api.createMatch(id.current, league.id, f, f.date_options ? null : Number(repeat) || null), {
    leagueId: league.id,
    onSuccess: (_id, [f]) => {
      const coming = !!f.date_options || new Date(f.starts_at).getTime() > Date.now();
      toast(f.date_options ? 'Sondaggio partito' : coming ? 'Convocazione inviata' : 'Partita registrata');
      leave.current?.();
      router.replace(coming ? `/match/${id.current}?fresh=1` : `/match/${id.current}`);
    },
  });
  const leave = useRef<() => void>(undefined);
  // si offre solo se c'e' una partita da ripetere, e segue i dati anche se arrivano dopo il modulo
  const again = useMemo(() => (usualMatch(matches) ? suggest(matches) : null), [matches]);
  const when = again && `${fmtDay(again.starts_at).toLowerCase()} alle ${fmtTime(again.starts_at)}`;

  return (
    <Screen>
      {again && (
        <Section card title="Come l'ultima volta" gap={12}>
          <Text tone="dim">{`${when!.replace(/^./, (x) => x.toUpperCase())}, ${again.venue}. ${perSide(again)} contro ${perSide(again)}${again.internal ? ', fra di noi' : ''}.`}</Text>
          <Button testID="same-again" title="Convoca così" busy={create.busy} onPress={() => confirm('Convocare?', `${again.venue}, ${when}. L'avviso parte subito.`, 'Convoca', () => create.run(again), false)} />
          <Text v="small" tone="dim">Oppure cambia qui sotto quello che serve.</Text>
        </Section>
      )}
      <MatchFormView
        initial={initial}
        venues={venues}
        rivals={rivals}
        leaveRef={leave}
        poll
        submitLabel={(past) => (past ? 'Registra la partita' : 'Convoca')}
        busy={create.busy}
        error={create.error?.message}
        onSubmit={create.run}
        extra={(f) => !f.date_options && (
          <Labeled label="Si ripete" hint={repeat === '0' ? undefined : 'La convocazione successiva parte da sola una settimana prima.'}>
            <Segmented value={repeat} onChange={setRepeat} options={[{ value: '0', label: 'No' }, { value: '1', label: 'Ogni settimana' }, { value: '2', label: 'Ogni due' }]} />
          </Labeled>
        )}
      />
    </Screen>
  );
}

/** Parte dalla partita di sempre: stesso campo, stessi posti, stessa quota, la prima settimana libera. */
function suggest(matches: Match[]): MatchForm {
  const usual = usualMatch(matches);
  const blank = { notes: '', opponent: '', date_options: null };
  if (!usual) {
    const d = new Date();
    d.setHours(21, 0, 0, 0);
    do d.setDate(d.getDate() + 1); while (d.getTime() < Date.now());
    return { ...blank, starts_at: d.toISOString(), duration: 60, venue: '', address: '', max_players: 10, fee_cents: null, internal: false };
  }
  const taken = matches.filter((m) => m.status !== 'cancelled').map((m) => m.starts_at);
  return { ...blank, starts_at: nextFreeWeek(new Date(usual.starts_at), taken).toISOString(), duration: usual.duration_min, venue: usual.venue, address: usual.address ?? '', max_players: usual.max_players, fee_cents: usual.fee_cents, internal: !!usual.internal };
}
