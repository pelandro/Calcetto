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
import { useTheme, type Colors } from '@/theme';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import type { IconName } from '@/ui/icons';
import { IconBadge } from '@/ui/IconBadge';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const ICON: Record<string, IconName> = {
  match_created: 'calendarPlus', match_updated: 'clock', match_cancelled: 'close', waitlist_promoted: 'check', player_dropped: 'users', teams_published: 'swap',
  rsvp_reminder: 'bell', match_reminder: 'bell', voting_open: 'star', voting_reminder: 'star', results_published: 'crown', season_closed: 'trophy',
  result_reminder: 'ball', role_changed: 'users',
};

/** Il colore dice il genere di avviso prima di leggerlo: oro per le pagelle, granata per le partite, rosso se salta. */
function toneOf(kind: string, c: Colors): [string, string] {
  if (kind === 'voting_open' || kind === 'voting_reminder') return [c.accent, c.onAccent];
  if (kind === 'results_published' || kind === 'season_closed') return [c.highlight, c.onHighlight];
  if (kind === 'match_created' || kind === 'teams_published') return [c.primary, c.onPrimary];
  if (kind === 'match_cancelled') return [c.dangerFill, '#FFFFFF'];
  if (kind === 'waitlist_promoted') return [c.good, c.onGood];
  return [c.raised, c.accentInk];
}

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
      left={<IconBadge name={ICON[n.kind] ?? 'bell'} fill={toneOf(n.kind, c)[0]} ink={toneOf(n.kind, c)[1]} dot={fresh.has(n.id)} />}
      title={n.title}
      subtitle={`${n.body}\n${timeAgo(n.created_at, now)}${leagues && leagues.length > 1 ? `, ${leagues.find((l) => l.id === n.league_id)?.name ?? ''}` : ''}`}
      subtitleLines={4}
      chevron={false}
      onPress={() => open(n)}
    />
  );

  return (
    <Screen refresh loading={!data}>
      {!data ? (
        <Loading of={inbox}><Skeleton height={300} /></Loading>
      ) : !data.length ? (
        <Empty icon="bell" title="Nessuna notifica" body="Convocazioni, posti liberati e pagelle compariranno qui." />
      ) : (
        <View style={{ gap: 22 }}>
          {byAge(grouped(data), now).map(([title, threads]) => (
            <Section key={title} title={title} gap={10}>
              <Group>{threads.map((list) => <Thread key={list[0].id} list={list} row={row} />)}</Group>
            </Section>
          ))}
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

/** Oggi, negli ultimi sette giorni, prima: conta l'avviso piu' recente di ogni gruppo. */
function byAge(threads: AppNotification[][], now: number) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const age = (list: AppNotification[]) => {
    const at = new Date(list[0].created_at).getTime();
    return at >= today ? 'Oggi' : at >= today - 6 * 86_400_000 ? 'Questa settimana' : 'Prima';
  };
  return (['Oggi', 'Questa settimana', 'Prima'] as const)
    .map((title) => [title, threads.filter((t) => age(t) === title)] as const)
    .filter(([, list]) => list.length > 0);
}

/** L'ultimo avviso in vista, i precedenti a richiesta. */
function Thread({ list, row }: { list: AppNotification[]; row: (n: AppNotification) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [first, ...older] = list;
  const more = older.length === 1 ? 'un altro avviso' : `altri ${older.length} avvisi`;
  return (
    <View>
      <View>
        {row(first)}
        {older.length > 0 && (
          // una riga piccola sotto il testo, non un'altra voce dell'elenco
          <Pressable testID="older-notices" accessibilityRole="button" accessibilityLabel={open ? 'Nascondi i precedenti' : `Mostra ${more} su questa partita`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ pressed }) => [{ marginTop: -8, minHeight: 36, paddingLeft: 69, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 18 }, pressed && { opacity: 0.6 }]}>
            <Text v="tiny" tone="dim">{open ? 'Nascondi' : `+ ${more}`}</Text>
          </Pressable>
        )}
      </View>
      {open && older.map(row)}
    </View>
  );
}
