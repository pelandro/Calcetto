import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { keys } from '@/data/keys';
import { count } from '@/lib/format';
import { forgetInvite } from '@/state/invite';
import { useSession } from '@/state/session';
import { font } from '@/theme';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function JoinLeague() {
  const params = useLocalSearchParams<{ code?: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const { selectLeague } = useSession();
  const [input, setInput] = useState(params.code ?? '');
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const preview = useQuery({ queryKey: ['invite', code], queryFn: () => api.previewInvite(code), enabled: code.length === 8, staleTime: 0, gcTime: 0, retry: false });
  useEffect(() => void forgetInvite(), []);

  const join = useAction(async () => {
    const id = await api.joinLeague(code);
    await qc.refetchQueries({ queryKey: keys.leagues });
    return id;
  }, {
    onSuccess: (id) => {
      selectLeague(id);
      toast('Sei dentro');
      router.dismissTo('/home');
    },
  });

  const p = preview.data;
  return (
    <Screen contentStyle={{ gap: 20 }}>
      <Field
        label="Codice d'invito" testID="code" value={input} onChangeText={setInput} autoCapitalize="characters" autoCorrect={false} maxLength={12} autoFocus={!params.code}
        placeholder="ABCD-2345" style={{ fontFamily: font.display, fontSize: 28, letterSpacing: 2, minHeight: 64 }}
        hint="Otto fra lettere e numeri. Lo trova chi amministra la lega, in Gestione lega."
        error={(preview.error as Error | null)?.message ?? join.error?.message}
      />
      {p && (
        <Ticket>
          <View style={{ gap: 6 }}>
            <Text v="title">{p.league_name}</Text>
            <Text tone="dim">
              {p.guest_name
                ? `Il profilo «${p.guest_name}» diventa tuo, con le partite già giocate.`
                : count(p.members, 'giocatore', 'giocatori')}
            </Text>
          </View>
        </Ticket>
      )}
      <Button testID="submit" title={p?.already_member ? 'Fai già parte di questa lega' : 'Entra nella lega'} busy={join.busy || preview.isFetching} disabled={!p || p.already_member} onPress={() => join.run()} />
    </Screen>
  );
}
