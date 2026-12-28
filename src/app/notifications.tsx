import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/data/actions';
import { inboxQuery } from '@/data/queries';
import type { AppNotification } from '@/domain/types';
import { timeAgo } from '@/lib/format';
import { useNow } from '@/lib/now';
import { routeFor } from '@/lib/push';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Icon, type IconName } from '@/ui/icons';
import { Group, Row } from '@/ui/List';
import { Screen } from '@/ui/Screen';

const ICON: Record<string, IconName> = {
  match_created: 'calendarPlus', match_updated: 'clock', match_cancelled: 'close', waitlist_promoted: 'check', player_dropped: 'users', teams_published: 'swap',
  rsvp_reminder: 'bell', match_reminder: 'bell', voting_open: 'star', voting_reminder: 'star', results_published: 'crown', season_closed: 'trophy',
  result_reminder: 'ball', role_changed: 'users',
};

export default function Notifications() {
  const { c } = useTheme();
  const { leagues, league, selectLeague } = useSession();
  const inbox = useQuery(inboxQuery);
  const { data, refetch } = inbox;
  const now = useNow();
  // le nuove restano evidenziate finche' si guarda la schermata, anche se risultano gia' lette
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const news = (data ?? []).filter((n) => !n.read_at && !fresh.has(n.id));
  if (news.length) setFresh(new Set([...fresh, ...news.map((n) => n.id)]));
  const unread = data?.some((n) => !n.read_at);
  useEffect(() => {
    if (unread) void api.markAllRead().then(() => refetch(), () => {}); // senza rete si riprova alla prossima apertura
  }, [unread, refetch]);

  const open = (n: AppNotification) => {
    if (n.league_id && n.league_id !== league?.id) selectLeague(n.league_id);
    router.push(routeFor(n) as never);
  };

  return (
    <Screen refresh>
      {!data ? (
        <Loading of={inbox}><Skeleton height={300} /></Loading>
      ) : !data.length ? (
        <Empty icon="bell" title="Nessuna notifica" body="Convocazioni, posti liberati e pagelle compariranno qui." />
      ) : (
        <Group>
          {data.map((n) => (
            <Row
              key={n.id}
              left={<View style={{ width: 24, alignItems: 'center' }}><Icon name={ICON[n.kind] ?? 'bell'} size={21} color={fresh.has(n.id) ? c.accentInk : c.faint} /></View>}
              title={n.title}
              subtitle={`${n.body}\n${timeAgo(n.created_at, now)}${leagues && leagues.length > 1 ? `, ${leagues.find((l) => l.id === n.league_id)?.name ?? ''}` : ''}`}
              subtitleLines={4}
              chevron={false}
              onPress={() => open(n)}
            />
          ))}
        </Group>
      )}
    </Screen>
  );
}
