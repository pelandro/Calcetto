import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { roleOrder } from '@/domain/roles';
import type { Match, RosterEntry, Side } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';
import { TeamDot } from './Score';

/** Le due formazioni affiancate, in ordine di ruolo dalla porta in avanti. */
export function Lineups({ match, roster }: { match: Match; roster: RosterEntry[] }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const side = (s: Side) => (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 }}>
        <TeamDot side={s} />
        <Text v="label" numberOfLines={1} style={{ flex: 1 }}>{s === 'A' ? match.team_a_name : match.team_b_name}</Text>
      </View>
      {roster
        .filter((r) => r.team === s)
        .map((r) => ({ r, role: r.played_role ?? member(r.member_id)?.primary_role ?? 'JOL' }))
        .sort((a, b) => roleOrder(a.role) - roleOrder(b.role))
        .map(({ r, role }) => (
          <Pressable key={r.member_id} accessibilityRole="button" onPress={() => router.push(`/player/${r.member_id}`)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46 }, pressed && { opacity: 0.6 }]}>
            <Avatar member={member(r.member_id)} size={32} />
            <View style={{ flex: 1 }}>
              <Text v="smallStrong" numberOfLines={1}>{name(r.member_id)}</Text>
              <Text v="tiny" tone="dim">{role}</Text>
            </View>
          </Pressable>
        ))}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 16, backgroundColor: c.surface, borderRadius: radius.surface, padding: 18 }}>
      {side('A')}
      <View style={{ width: 1, backgroundColor: c.chalk }} />
      {side('B')}
    </View>
  );
}
