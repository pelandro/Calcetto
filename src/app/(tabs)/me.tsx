import { router } from 'expo-router';
import { PlayerProfile } from '@/components/player/PlayerProfile';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { IconButton } from '@/ui/Button';
import { Loading, Skeleton } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function Me() {
  const { me } = useCurrentLeague();
  const { member, essential } = useLeagueData();
  const m = member(me.id);
  return (
    <Screen refresh loading={!m} title={m?.name ?? 'Profilo'} actions={<IconButton testID="settings" filled="surface" icon="settings" label="Impostazioni" onPress={() => router.push('/settings')} />}>
      {m ? <PlayerProfile member={m} own /> : <Loading of={essential}><Skeleton height={300} /></Loading>}
    </Screen>
  );
}
