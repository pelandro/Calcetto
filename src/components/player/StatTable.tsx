import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

export interface Stat { label: string; value: string }

/** Numeri in griglia, separati da linee leggere. */
export function StatTable({ stats, columns = 3 }: { stats: Stat[]; columns?: number }) {
  const { c } = useTheme();
  const rows: Stat[][] = [];
  for (let i = 0; i < stats.length; i += columns) rows.push(stats.slice(i, i + columns));
  return (
    <View>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', borderTopWidth: i ? 1 : 0, borderTopColor: c.chalk, paddingVertical: 12 }}>
          {row.map((s) => (
            <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={{ flex: 1, paddingRight: 8 }}>
              <Text v="title" tabular numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 28, lineHeight: 34 }}>{s.value}</Text>
              <Text v="small" tone="dim">{s.label}</Text>
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, k) => <View key={k} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}
