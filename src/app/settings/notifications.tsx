import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { api } from '@/data/actions';
import { keys } from '@/data/keys';
import { prefsQuery } from '@/data/queries';
import { toAppError } from '@/lib/errors';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { useSession } from '@/state/session';
import { ToggleRow } from '@/ui/controls';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const TOPICS = [
  { key: 'match_new', title: 'Nuove partite', body: 'Quando arriva una convocazione.' },
  { key: 'match_changes', title: 'Cambi di programma', body: 'Orario, campo, formazione, posti che si liberano, annullamenti.' },
  { key: 'reminders', title: 'Promemoria partita', body: 'Se non hai ancora risposto, prima di giocare e, per chi organizza, se manca il risultato.' },
  { key: 'voting', title: 'Pagelle da fare', body: 'Quando si apre la votazione, poi due promemoria se non hai ancora votato.' },
  { key: 'results', title: 'Pagelle pubblicate', body: 'I voti, l\'MVP e la chiusura della stagione.' },
] as const;

export default function NotificationSettings() {
  const qc = useQueryClient();
  const toast = useToast();
  const { session } = useSession();
  const prefs = useQuery(prefsQuery);
  const { data } = prefs;
  const [state, setState] = useState<PushState | null>(null);
  useFocusEffect(useCallback(() => void pushState().then(setState), []));

  const toggle = async (key: (typeof TOPICS)[number]['key'], value: boolean) => {
    const before = qc.getQueryData(keys.prefs);
    qc.setQueryData(keys.prefs, (d: object | undefined) => d && { ...d, [key]: value });
    try {
      await api.updatePrefs(session!.user.id, { [key]: value });
    } catch (e) {
      qc.setQueryData(keys.prefs, before);
      toast(toAppError(e).message, 'error');
    }
  };

  return (
    <Screen>
      {state === 'undetermined' && <Empty icon="bell" title="Le notifiche sono spente" body="Attivale per sapere subito quando si gioca e quando escono le pagelle." action="Attiva" onAction={() => void enablePush().then(setState)} />}
      {state === 'denied' && <Empty icon="bell" title="Notifiche bloccate dal telefono" body="Riattivale dalle impostazioni di sistema." action="Apri le impostazioni" onAction={() => void Linking.openSettings()} />}
      {!data ? <Loading of={prefs}><Skeleton height={320} /></Loading> : <Group>{TOPICS.map((t) => <ToggleRow key={t.key} title={t.title} subtitle={t.body} value={data[t.key]} onChange={(v) => void toggle(t.key, v)} />)}</Group>}
      <Text v="small" tone="dim">{state === 'unavailable' ? 'Su questa versione gli avvisi non fanno suonare il telefono: li trovi tutti nella campanella della Home.' : 'Quello che spegni qui non fa suonare il telefono, ma resta leggibile nella campanella della Home.'}</Text>
    </Screen>
  );
}
