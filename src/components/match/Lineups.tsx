import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { flip, playedRoles, type Lineup } from '@/domain/lineup';
import { ROLE_NAME, roleOrder } from '@/domain/roles';
import type { Match } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { Avatar } from '@/ui/Avatar';
import { Segmented } from '@/ui/controls';
import { Text } from '@/ui/Text';
import { Pitch } from './Pitch';

/** La nostra formazione. L'altra squadra (chi dei nostri gioca di la', o tutta, fra di noi) si vede chiedendolo. */
export function Lineups({ match, lineup, maybe, children }: { match: Match; lineup: Lineup; maybe?: number; children?: ReactNode }) {
  const { member, name, skills } = useLeagueData();
  const [side, setSide] = useState<'A' | 'B'>('A');
  const roles = playedRoles(lineup, skills);
  const two = !!lineup.rival || lineup.others.length > 0;
  const view = side === 'B' && lineup.rival ? flip(lineup) : lineup;
  const people = (ids: string[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {[...ids].sort((a, b) => roleOrder(roles[a]) - roleOrder(roles[b])).map((id) => (
        <Pressable key={id} accessibilityRole="button" onPress={() => router.push(`/player/${id}`)} style={({ pressed }) => [{ flexBasis: '50%', minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingRight: 8 }, pressed && { opacity: 0.6 }]}>
          <Avatar member={member(id)} size={34} />
          <View style={{ flex: 1 }}>
            <Text v="smallStrong" numberOfLines={1}>{name(id)}</Text>
            <Text v="tiny" tone="dim" numberOfLines={2}>{ROLE_NAME[roles[id]]}{member(id)?.shirt_number != null ? `\nMaglia ${member(id)!.shirt_number}` : ''}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      {two && <Segmented value={side} onChange={setSide} options={[{ value: 'A', label: match.team_a_name, testID: 'side-A' }, { value: 'B', label: match.team_b_name, testID: 'side-B' }]} />}
      {side === 'B' && two && !lineup.rival ? (
        <View style={{ gap: 6 }}>
          <Text v="small" tone="dim">Dei nostri, {lineup.others.length === 1 ? 'questa volta gioca' : 'questa volta giocano'} con {match.team_b_name}:</Text>
          {people(lineup.others)}
        </View>
      ) : (
        <>
          <Pitch lineup={view} maybe={side === 'A' ? maybe : 0} />
          {view.bench.length > 0 && <View style={{ gap: 6 }}><Text v="strong">In panchina</Text>{people(view.bench)}</View>}
          {children}
        </>
      )}
    </View>
  );
}
