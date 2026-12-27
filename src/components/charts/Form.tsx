import { View } from 'react-native';
import { fmtAvg, fmtFixed } from '@/lib/format';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** Ultime pagelle, dalla piu' vecchia alla piu' recente (in evidenza). L'altezza va da 4 a 10. */
export function Form({ values, small }: { values: number[]; small?: boolean }) {
  const { c } = useTheme();
  const room = small ? 44 : 78;
  return (
    <View accessible accessibilityLabel={`Ultime pagelle: ${values.map(fmtAvg).join(', ')}`} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {values.map((v, i) => {
        const last = i === values.length - 1;
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Text v={small ? 'tiny' : 'small'} tone={last ? 'text' : 'dim'} tabular allowFontScaling={false} style={{ marginBottom: 5 }}>{v === 10 ? '10' : fmtFixed(v, 1)}</Text>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: last ? c.accentInk : c.track }} />
            <View style={{ width: 2, height: Math.max(4, ((v - 4) / 6) * room), backgroundColor: last ? c.accentInk : c.track }} />
          </View>
        );
      })}
    </View>
  );
}
