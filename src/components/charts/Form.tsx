import { View } from 'react-native';
import { fmtAvg, fmtFixed } from '@/lib/format';
import { useTheme, voteColor } from '@/theme';
import { Text } from '@/ui/Text';

/** Ultime cinque pagelle, dalla piu' vecchia alla piu' recente. */
export function Form({ values, small }: { values: number[]; small?: boolean }) {
  const { c } = useTheme();
  const size = small ? 30 : 46;
  return (
    <View accessible accessibilityLabel={`Ultime pagelle: ${values.map(fmtAvg).join(', ')}`} style={{ flexDirection: 'row', gap: small ? 3 : 6 }}>
      {values.map((v, i) => (
        <View key={i} style={{ width: small ? size : undefined, flex: small ? undefined : 1, height: size, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised }}>
          <Text v={small ? 'tiny' : 'label'} tabular allowFontScaling={false} style={{ color: voteColor(v, c) }}>{v === 10 ? '10' : fmtFixed(v, 1)}</Text>
        </View>
      ))}
    </View>
  );
}
