import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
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
            <Stem height={Math.max(4, ((v - 4) / 6) * room)} color={last ? c.accentInk : c.track} wait={200 + i * 80} />
          </View>
        );
      })}
    </View>
  );
}

/** Il gambo cresce dal basso, uno dopo l'altro, e porta su il pallino col suo voto. */
function Stem({ height, color, wait }: { height: number; color: string; wait: number }) {
  const grow = useSharedValue(0);
  useEffect(() => { grow.value = withDelay(wait, withTiming(1, { duration: 420 })); }, [grow, wait]);
  const style = useAnimatedStyle(() => ({ height: height * grow.value }));
  return <Animated.View style={[{ width: 2, backgroundColor: color }, style]} />;
}
