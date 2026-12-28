import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';
import LEAVES from '../../../assets/foglie.png';

/** Altezza delle foglie rispetto alla larghezza. */
export const LEAVES_RATIO = 372 / 612;

/** Le foglie d'oro che salgono dal fondo della maglia. */
export const Foliage = ({ width, flip, style }: { width: number; flip?: boolean; style?: StyleProp<ImageStyle> }) => (
  <Image source={LEAVES} contentFit="contain" accessible={false} style={[{ width, height: width * LEAVES_RATIO }, flip && { transform: [{ scaleX: -1 }] }, style]} />
);
