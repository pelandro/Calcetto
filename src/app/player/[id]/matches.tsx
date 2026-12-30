import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { HistoryRow } from '@/components/player/HistoryRow';
import { historyQuery } from '@/data/queries';
import { count } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Loading, Skeleton } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function PlayerMatches() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { seasons } = useLeagueData();
  const query = useQuery(historyQuery(league.id, id));
  const { data } = query;
  if (!data) return <Screen loading><Loading of={query}><Skeleton height={400} /></Loading></Screen>;
  const sorted = [...data].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  return (
    <Screen>
      {seasons.map((s) => {
        const list = sorted.filter((h) => h.season_id === s.id);
        return list.length ? (
          <Section key={s.id} title={s.name} right={<Text v="small" tone="dim">{count(list.length, 'partita', 'partite')}</Text>}>
            <Group>{list.map((h) => <HistoryRow key={h.match_id} h={h} />)}</Group>
          </Section>
        ) : null;
      })}
    </Screen>
  );
}
