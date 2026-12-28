import { Image } from 'expo-image';
import CREST from '../../../assets/stemma.png';

/** Lo stemma di Ognissanti FC, con le due stelle. Il disegno e' in scripts/club. */
export const Crest = ({ height }: { height: number }) => (
  <Image source={CREST} contentFit="contain" accessible={false} style={{ height, width: (height * 220) / 300 }} />
);
