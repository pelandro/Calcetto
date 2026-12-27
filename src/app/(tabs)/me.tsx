import { router } from 'expo-router';
import { PlayerProfile } from '@/components/player/PlayerProfile';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { IconButton } from '@/ui/Button';
import { Skeleton } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';

export default function Me() {
  const { league, me, canManage } = useCurrentLeague();
  const { member } = useLeagueData();
  const m = member(me.id);
  return (
    <Screen refresh title={m?.name ?? 'Profilo'} actions={<IconButton testID="edit-profile" icon="edit" label="Modifica il profilo" onPress={() => router.push('/settings/profile')} />}>
      {m ? <PlayerProfile member={m} own /> : <Skeleton height={300} />}
      <Section title="Impostazioni">
        <Group>
          <Row testID="go-profile" icon="edit" title="Il tuo profilo" subtitle="Foto, soprannome, ruoli, numero" onPress={() => router.push('/settings/profile')} />
          <Row testID="go-notifications" icon="bell" title="Notifiche" onPress={() => router.push('/settings/notifications')} />
          <Row testID="go-league" icon="shield" title={canManage ? 'Gestione lega' : 'La lega'} subtitle={league.name} onPress={() => router.push('/league')} />
          <Row testID="go-account" icon="settings" title="Aspetto, account e privacy" onPress={() => router.push('/settings/account')} />
        </Group>
      </Section>
    </Screen>
  );
}
