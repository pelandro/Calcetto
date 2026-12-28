import { View } from 'react-native';
import { daysUntil, fmtDate, fmtTime, relativeDay } from '@/lib/format';
import { useNow } from '@/lib/now';
import { Text } from '@/ui/Text';

/** Giorno e ora, su due righe leggere. */
export function When({ iso, color }: { iso: string; color?: string }) {
  const now = new Date(useNow());
  const days = daysUntil(iso, now);
  return (
    <View accessible accessibilityRole="header">
      <Text v="hero" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={{ color }}>{days > -2 && days < 7 ? relativeDay(iso, now) : fmtDate(iso)}</Text>
      <Text v="hero" maxFontSizeMultiplier={1.1} style={{ color }}>{fmtTime(iso)}</Text>
    </View>
  );
}
