import { router } from 'expo-router';
import { useCurrentLeague } from '@/state/session';
import { Group, Row } from '@/ui/List';
import { Screen } from '@/ui/Screen';

export default function Settings() {
  const { league, canManage } = useCurrentLeague();
  return (
    <Screen>
      <Group>
        <Row testID="go-notifications" icon="bell" title="Notifiche" onPress={() => router.push('/settings/notifications')} />
        <Row testID="go-league" icon="shield" title={canManage ? 'Gestione lega' : 'La lega'} subtitle={league.name} onPress={() => router.push('/league')} />
        <Row testID="go-account" icon="settings" title="Aspetto, account e privacy" onPress={() => router.push('/settings/account')} />
      </Group>
    </Screen>
  );
}
