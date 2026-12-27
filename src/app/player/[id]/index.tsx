import { useLocalSearchParams } from 'expo-router';
import { PlayerProfile } from '@/components/player/PlayerProfile';
import { useLeagueData } from '@/state/league-data';
import { Empty, Skeleton } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { member, loading } = useLeagueData();
  const m = member(id);
  return (
    <Screen refresh>
      {m ? <PlayerProfile member={m} key={id} /> : loading ? <Skeleton height={300} /> : <Empty icon="users" title="Giocatore non trovato" body="Forse gioca in un'altra delle tue leghe." />}
    </Screen>
  );
}
