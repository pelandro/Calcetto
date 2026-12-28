import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme';

/** Arco da 40 a 100, la scala dell'Overall. Blu come nel grafico: il lime sul bianco non si distingue. */
export function Gauge({ value, size = 148, children }: { value: number; size?: number; children: ReactNode }) {
  const { c } = useTheme();
  const stroke = 13;
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const sweep = 0.72;
  const share = Math.min(1, Math.max(0.02, (value - 40) / 60));
  const arc = (color: string, part: number) => (
    <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={[round * sweep * part, round]} transform={`rotate(${90 + (1 - sweep) * 180} ${size / 2} ${size / 2})`} />
  );
  return (
    <View style={{ width: size, height: size * 0.88 }}>
      <Svg width={size} height={size}>{arc(c.raised, 1)}{arc(c.accentInk, share)}</Svg>
      <View style={[StyleSheet.absoluteFill, { height: size, alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}
