import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@/theme';
import PITCH from '../../assets/pitch.jpg';

/** Il pallone sul sintetico: apre la prossima partita e il benvenuto. Il testo sopra e' sempre bianco. */
export function PitchHero({ children, minHeight }: { children: ReactNode; minHeight: number }) {
  return (
    <View style={[styles.box, { minHeight }]}>
      <PitchImage />
      {children}
    </View>
  );
}

export function PitchImage() {
  return (
    <>
      <Image source={PITCH} contentFit="cover" contentPosition="right" style={StyleSheet.absoluteFill} accessible={false} />
      <LinearGradient colors={['rgba(5, 18, 66, 0.72)', 'rgba(5, 18, 66, 0.12)', 'rgba(5, 18, 66, 0)']} locations={[0, 0.42, 1]} style={StyleSheet.absoluteFill} />
    </>
  );
}

/** Pannello smerigliato appoggiato sull'immagine. */
export function Glass({ children }: { children: ReactNode }) {
  return (
    <View style={styles.glass}>
      <BlurView intensity={36} tint="dark" style={[StyleSheet.absoluteFill, { borderRadius: radius.surface - 6, overflow: 'hidden' }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6, 20, 66, 0.5)' }]} />
      {children}
    </View>
  );
}

/** Testo piccolo sull'immagine: resta leggibile anche se un nome lungo finisce sul pallone. */
export const caption = { color: 'rgba(255, 255, 255, 0.92)', maxWidth: '52%', textShadowColor: 'rgba(5, 18, 66, 0.95)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } } as const;

export const onPitch = { text: '#FFFFFF', dim: 'rgba(255, 255, 255, 0.86)', fill: 'rgba(255, 255, 255, 0.18)', line: 'rgba(255, 255, 255, 0.24)' } as const;

const styles = StyleSheet.create({
  box: { borderRadius: radius.surface + 4, overflow: 'hidden', backgroundColor: '#123A9C', padding: 12, justifyContent: 'space-between', gap: 24 },
  glass: { borderRadius: radius.surface - 6, overflow: 'hidden', padding: 14, gap: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: onPitch.line },
});
