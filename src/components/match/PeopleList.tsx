import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useLeagueData } from '@/state/league-data';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';

/** Persone con la stessa risposta: facce e nomi in griglia, su due colonne. */
export function PeopleList({ title, ids, dim, note, notes }: {
  title: string; ids: string[]; dim?: boolean; note?: ReactNode;
  /** Una riga sotto il nome di qualcuno: chi l'ha portato. */
  notes?: Record<string, string>;
}) {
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
          <Pressable key={id} accessibilityRole="button" onPress={() => router.push(`/player/${id}`)} style={({ pressed }) => [{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingRight: 8 }, pressed && { opacity: 0.5 }]}>
            {/* chi non gioca si smorza nella faccia e nel colore del nome, che resta leggibile */}
            <View style={dim && { opacity: 0.55 }}><Avatar member={member(id)} size={34} /></View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} tone={dim ? 'dim' : 'text'}>{name(id)}</Text>
              {(notes?.[id] || member(id)?.is_guest) && <Text v="tiny" tone="dim" numberOfLines={1}>{notes?.[id] ?? 'Ospite'}</Text>}
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
