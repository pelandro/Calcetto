import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useLeagueData } from '@/state/league-data';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';

/** Persone con la stessa risposta: facce e nomi in griglia, su due colonne. */
export function PeopleList({ title, ids, dim, note }: { title: string; ids: string[]; dim?: boolean; note?: ReactNode }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  if (!ids.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text v="label">{title}</Text>
        <Text v="label" tone="faint" tabular>{ids.length}</Text>
      </View>
      {note}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {ids.map((id) => (
          <Pressable key={id} accessibilityRole="button" onPress={() => router.push(`/player/${id}`)} style={({ pressed }) => [{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingRight: 8 }, (dim || pressed) && { opacity: pressed ? 0.5 : 0.65 }]}>
            <Avatar member={member(id)} size={34} />
            <Text v="body" numberOfLines={1} style={{ flex: 1, color: c.text }}>{name(id)}{member(id)?.is_guest ? <Text v="small" tone="dim"> ospite</Text> : null}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
