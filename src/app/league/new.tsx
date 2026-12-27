import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { api, useAction } from '@/data/actions';
import { keys } from '@/data/keys';
import { seasonNameFor } from '@/lib/format';
import { useSession } from '@/state/session';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function NewLeague() {
  const qc = useQueryClient();
  const toast = useToast();
  const { selectLeague } = useSession();
  const [name, setName] = useState('');
  const [season, setSeason] = useState(seasonNameFor());
  const create = useAction(async () => {
    const id = await api.createLeague(name, season);
    await qc.refetchQueries({ queryKey: keys.leagues });
    return id;
  }, {
    onSuccess: (id) => {
      selectLeague(id);
      toast('Lega creata');
      router.dismissTo('/home');
      router.push('/league');
    },
  });
  return (
    <Screen contentStyle={{ gap: 20 }}>
      <Field label="Nome della lega" testID="league-name" value={name} onChangeText={setName} maxLength={40} placeholder="Per esempio: Giovedì alle 9" autoFocus />
      <Field label="Prima stagione" value={season} onChangeText={setSeason} maxLength={30} hint="A fine anno la archivi e ne apri un'altra: le statistiche di carriera restano." error={create.error?.message} />
      <Button testID="submit" title="Crea la lega" busy={create.busy} disabled={name.trim().length < 2 || !season.trim()} onPress={() => create.run()} />
    </Screen>
  );
}
