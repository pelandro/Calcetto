import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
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
import { Text } from '@/ui/Text';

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

  const row = (n: AppNotification) => (
    <Row
      key={n.id}
      left={<View style={{ width: 24, alignItems: 'center' }}><Icon name={ICON[n.kind] ?? 'bell'} size={21} color={fresh.has(n.id) ? c.accentInk : c.faint} /></View>}
      title={n.title}
      subtitle={`${n.body}\n${timeAgo(n.created_at, now)}${leagues && leagues.length > 1 ? `, ${leagues.find((l) => l.id === n.league_id)?.name ?? ''}` : ''}`}
      subtitleLines={4}
      chevron={false}
      onPress={() => open(n)}
    />
  );

  return (
    <Screen refresh>
      {!data ? (
        <Loading of={inbox}><Skeleton height={300} /></Loading>
      ) : !data.length ? (
        <Empty icon="bell" title="Nessuna notifica" body="Convocazioni, posti liberati e pagelle compariranno qui." />
      ) : (
        <View style={{ gap: 12 }}>
          {grouped(data).map((list) => <Thread key={list[0].id} list={list} row={row} />)}
        </View>
      )}
    </Screen>
  );
}

/** Gli avvisi della stessa partita stanno insieme, nell'ordine del piu' recente. */
function grouped(all: AppNotification[]) {
  const groups = new Map<string, AppNotification[]>();
  for (const n of all) groups.set(n.match_id ?? n.id, [...(groups.get(n.match_id ?? n.id) ?? []), n]);
  return [...groups.values()];
}

/** L'ultimo avviso in vista, i precedenti a richiesta. */
function Thread({ list, row }: { list: AppNotification[]; row: (n: AppNotification) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [first, ...older] = list;
  const more = older.length === 1 ? 'un altro avviso' : `altri ${older.length} avvisi`;
  return (
    <Group>
      <View>
        {row(first)}
        {older.length > 0 && (
          // una riga piccola sotto il testo, non un'altra voce dell'elenco
          <Pressable testID="older-notices" accessibilityRole="button" accessibilityLabel={open ? 'Nascondi i precedenti' : `Mostra ${more} su questa partita`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ pressed }) => [{ marginTop: -8, minHeight: 36, paddingLeft: 55, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 18 }, pressed && { opacity: 0.6 }]}>
            <Text v="tiny" tone="dim">{open ? 'Nascondi' : `+ ${more}`}</Text>
          </Pressable>
        )}
      </View>
      {open && older.map(row)}
    </Group>
  );
}
