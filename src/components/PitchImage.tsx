import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import PITCH from '../../assets/pitch.jpg';

/** Il pallone sul sintetico granata: fa da sfondo al benvenuto. Il testo sopra e' sempre bianco. */
export function PitchImage() {
  return (
    <>
      <Image source={PITCH} contentFit="cover" contentPosition="right" style={StyleSheet.absoluteFill} accessible={false} />
      <LinearGradient colors={['rgba(36, 6, 8, 0.72)', 'rgba(36, 6, 8, 0.14)', 'rgba(36, 6, 8, 0)']} locations={[0, 0.42, 1]} style={StyleSheet.absoluteFill} />
    </>
  );
}

export const onPitch = { text: '#FFFFFF', dim: 'rgba(255, 255, 255, 0.86)' } as const;
