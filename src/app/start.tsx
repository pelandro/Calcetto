import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { pendingInvite } from '@/state/invite';
import { useSession } from '@/state/session';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Ha un account ma nessuna lega: entrare in una esistente o crearne una. */
export default function Start() {
  const { profile, signOut } = useSession();
  useEffect(() => {
    void pendingInvite().then((code) => code && router.push({ pathname: '/league/join', params: { code } }));
  }, []);
  return (
    <Screen title={`Ciao ${profile?.nickname || profile?.full_name.split(' ')[0] || ''}`.trim()}>
      <Text tone="dim">Manca solo la squadra. Se un amico ti ha dato un codice, entra nella sua lega. Altrimenti creane una e invita gli altri.</Text>
      <View style={{ gap: 10 }}>
        <Button testID="join" title="Ho un codice d'invito" onPress={() => router.push('/league/join')} />
        <Button testID="create" kind="secondary" title="Crea una lega" onPress={() => router.push('/league/new')} />
        <Button kind="plain" title="Modifica il profilo" onPress={() => router.push('/settings/profile')} />
        <Button kind="plain" title="Esci dall'account" onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}
