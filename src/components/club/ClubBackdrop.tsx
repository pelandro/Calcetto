import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { club } from '@/theme';
import { Foliage } from './Foliage';

export type ClubTone = 'black' | 'white' | 'maroon';

/** Fondo e scritte di ogni maglia. Le scritte sono leggibili sul loro fondo con almeno 4,5:1. */
export const CLUB_TONES = {
  black: { base: club.black, pins: '#2F271C', ink: '#FFFFFF', dim: '#D8CDBB', loud: club.goldLight },
  white: { base: club.white, pins: '#EFE5D1', ink: club.maroonDeep, dim: '#6B4A43', loud: club.maroon },
  maroon: { base: club.maroon, pins: '#8F2A2B', ink: '#FFFFFF', dim: '#F3D9CF', loud: club.goldLight },
} as const;

/** La stoffa della maglia a tutta grandezza: righini, e foglie che salgono dal basso. Sta dietro a cio' che si condivide. */
export function ClubBackdrop({ tone = 'black', width, height, leaves = 0.8 }: {
  tone?: ClubTone; width: number; height: number;
  /** Larghezza delle foglie rispetto al fondo. Stanno nell'angolo, tenui: sono un motivo, non il soggetto. */
  leaves?: number;
}) {
  const t = CLUB_TONES[tone];
  const n = Math.ceil(width / 36);
  const step = width / n;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.base, overflow: 'hidden' }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={Array.from({ length: n }, (_, i) => `M${(i + 0.5) * step} 0V${height}`).join('')} stroke={t.pins} strokeWidth={1.5} />
      </Svg>
      <Foliage width={width * leaves} style={{ position: 'absolute', bottom: -width * leaves * 0.16, right: -width * leaves * 0.16, opacity: 0.5 }} />
    </View>
  );
}
