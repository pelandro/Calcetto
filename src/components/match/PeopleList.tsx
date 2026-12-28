import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useLeagueData } from '@/state/league-data';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';

/** Persone con la stessa risposta: facce e nomi in griglia, su due colonne. */
export function PeopleList({ title, ids, dim, note }: { title: string; ids: string[]; dim?: boolean; note?: ReactNode }) {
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
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1}>{name(id)}</Text>
              {member(id)?.is_guest && <Text v="tiny" tone="dim">Ospite</Text>}
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
