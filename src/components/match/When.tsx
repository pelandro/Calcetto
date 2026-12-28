import { View } from 'react-native';
import { fmtTime, splitDay } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useTheme } from '@/theme';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

/** Giorno a sinistra, ora a destra: le due cose che si cercano per prime. */
export function When({ iso }: { iso: string }) {
  const { c } = useTheme();
  const [title] = splitDay(iso, new Date(useNow()));
  return (
    <View accessible accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text v="title" accessibilityRole="none" numberOfLines={2} style={[{ flex: 1 }, title.length > 9 && { fontSize: 25, lineHeight: 29 }]}>{title}</Text>
      <Num bold size={62} color={c.accentInk}>{fmtTime(iso)}</Num>
    </View>
  );
}
