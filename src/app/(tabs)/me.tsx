import { router } from 'expo-router';
import { PlayerProfile } from '@/components/player/PlayerProfile';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Loading, Skeleton } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';

export default function Me() {
  const { league, me, canManage } = useCurrentLeague();
  const { member, essential } = useLeagueData();
  const m = member(me.id);
  return (
    <Screen refresh title={m?.name ?? 'Profilo'}>
      {m ? <PlayerProfile member={m} own /> : <Loading of={essential}><Skeleton height={300} /></Loading>}
      <Section title="Impostazioni">
        <Group>
          <Row testID="go-notifications" icon="bell" title="Notifiche" onPress={() => router.push('/settings/notifications')} />
          <Row testID="go-league" icon="shield" title={canManage ? 'Gestione lega' : 'La lega'} subtitle={league.name} onPress={() => router.push('/league')} />
          <Row testID="go-account" icon="settings" title="Aspetto, account e privacy" onPress={() => router.push('/settings/account')} />
        </Group>
      </Section>
    </Screen>
  );
}
