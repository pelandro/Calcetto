import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Arco che si riempie da 0 a 1: gli XP verso il prossimo punto. Dello stesso colore del grafico. */
export function Gauge({ share, size = 148, children }: { share: number; size?: number; children: ReactNode }) {
  const { c } = useTheme();
  const stroke = 13;
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const sweep = 0.72;
  const part = Math.min(1, Math.max(0.02, share));
  const length = round * sweep;
  const turn = `rotate(${90 + (1 - sweep) * 180} ${size / 2} ${size / 2})`;
  // all'apertura l'arco si disegna fino al suo punto
  const fill = useSharedValue(0.02);
  useEffect(() => { fill.value = withDelay(150, withTiming(part, { duration: 800, easing: Easing.out(Easing.cubic) })); }, [fill, part]);
  const drawn = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - fill.value) }));
  const ring = { cx: size / 2, cy: size / 2, r, fill: 'none', strokeWidth: stroke, strokeLinecap: 'round', transform: turn } as const;
  return (
    <View style={{ width: size, height: size * 0.88 }}>
      <Svg width={size} height={size}>
        <Circle {...ring} stroke={c.raised} strokeDasharray={[length, round]} />
        <AnimatedCircle {...ring} stroke={c.accentInk} strokeDasharray={[length, round]} animatedProps={drawn} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { height: size, alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}
