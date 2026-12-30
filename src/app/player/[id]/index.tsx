import { useLocalSearchParams } from 'expo-router';
import { PlayerProfile } from '@/components/player/PlayerProfile';
import { useLeagueData } from '@/state/league-data';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { member, loading, essential } = useLeagueData();
  const m = member(id);
  return (
    <Screen refresh loading={!m && loading}>
      {m ? <PlayerProfile member={m} key={id} /> : loading ? <Loading of={essential}><Skeleton height={300} /></Loading> : <Empty icon="users" title="Giocatore non trovato" body="Forse gioca in un'altra delle tue leghe." />}
    </Screen>
  );
}
