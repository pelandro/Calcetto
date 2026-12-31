import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { PlayerCard } from '@/components/card/PlayerCard';
import { ROLE_NAME, ROLES, roleOrder } from '@/domain/roles';
import { overallOf } from '@/domain/xp';
import type { Role } from '@/domain/types';
import { count } from '@/lib/format';
import { shareInvite } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Chips, Segmented } from '@/ui/controls';
import { Loading, Skeleton } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

type Sort = 'overall' | 'role' | 'name';
type Filter = Role | 'all';
/** Fino a qui si vedono tutti in due scorse: filtri e ordinamenti sarebbero solo ingombro. */
const FEW = 12;

export default function Players() {
  const { league } = useCurrentLeague();
  const { active, career, playerOf, cardOf, loading, essential } = useLeagueData();
  const { width } = useWindowDimensions();
  const [sort, setSort] = useState<Sort>('overall');
  const [role, setRole] = useState<Filter>('all');

  const byOverall = (a: string, b: string) => overallOf(career.get(b)) - overallOf(career.get(a));
  const list = active
    .filter((m) => role === 'all' || m.primary_role === role || m.secondary_role === role)
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name, 'it') : sort === 'role' ? roleOrder(a.primary_role) - roleOrder(b.primary_role) || byOverall(a.id, b.id) : byOverall(a.id, b.id) || a.name.localeCompare(b.name, 'it'),
    );

  const inner = Math.min(width, 640) - 40;
  const columns = inner > 520 ? 4 : inner > 300 ? 3 : 2;
  const w = Math.floor((inner - (columns - 1) * 12) / columns);

  return (
    <Screen
      refresh
      title="Giocatori"
      contentStyle={{ gap: 20 }}
      actions={<Button testID="invite" small kind="secondary" icon="userPlus" title="Invita" onPress={() => void shareInvite(league, league.invite_code)} />}>
      {/* cosa mostrare e in che ordine sono due domande diverse: due controlli */}
      {active.length > FEW && (
        <View style={{ gap: 10 }}>
          <Chips value={role} onChange={setRole} options={[{ value: 'all', label: 'Tutti' }, ...ROLES.map((r) => ({ value: r, label: ROLE_NAME[r] }))]} />
          <Segmented value={sort} onChange={setSort} options={[{ value: 'overall', label: 'Per Overall' }, { value: 'role', label: 'Per ruolo' }, { value: 'name', label: 'Per nome' }]} />
        </View>
      )}
      {loading ? (
        <Loading of={essential}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{Array.from({ length: 9 }, (_, i) => <Skeleton key={i} height={w * 1.42} width={w} />)}</View></Loading>
      ) : (
        // cambiando ordine o ruolo le carte si spostano invece di essere sostituite
        <LayoutAnimationConfig skipEntering>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {list.map((m) => (
              <Animated.View key={m.id} layout={LinearTransition.duration(300)} entering={FadeIn.duration(220)}>
                <Pressable testID={`player-${m.name}`} accessibilityRole="button" onPress={() => router.push(`/player/${m.id}`)} style={({ pressed }) => pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }}>
                  <PlayerCard compact player={playerOf(m)} stats={career.get(m.id)} card={cardOf(m.id)} width={w} />
                </Pressable>
              </Animated.View>
            ))}
          </View>
        </LayoutAnimationConfig>
      )}
      {!loading && <Text v="small" tone="dim">{list.length ? count(list.length, 'giocatore', 'giocatori') : 'Nessuno gioca in questo ruolo.'}</Text>}
    </Screen>
  );
}
