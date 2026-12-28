import type { ReactNode } from 'react';
import { Text as RNText, useWindowDimensions, type TextProps } from 'react-native';
import { font, useTheme } from '@/theme';

/**
 * Altezza di riga naturale del carattere dei numeri, in em. Le cifre ci stanno esattamente al centro:
 * si tiene quella, uguale su tutte le piattaforme, e si toglie l'aria con i margini.
 */
export const NUM_LINE = 1.58;
/** Spazio che un numero occupa davvero nell'impaginazione, in em. */
const BOX = 0.92;

/** I numeri che contano, nel carattere delle maglie: orari, risultati, voti, Overall, classifiche. */
export function Num({ size, color, bold = false, center, style, children, ...rest }: Omit<TextProps, 'allowFontScaling'> & {
  size: number; color?: string; children: ReactNode; center?: boolean;
  /** Il peso maggiore, per i numeri grandi da soli. */
  bold?: boolean;
}) {
  const { c } = useTheme();
  // i margini seguono il testo ingrandito, per questo la scala la si applica a mano
  const s = size * Math.min(useWindowDimensions().fontScale, size > 40 ? 1.15 : 1.4);
  const trim = -((NUM_LINE - BOX) / 2) * s;
  return (
    <RNText
      {...rest}
      allowFontScaling={false}
      style={[
        { fontFamily: bold ? font.numberBold : font.number, fontSize: s, lineHeight: s * NUM_LINE, marginVertical: trim, color: color ?? c.text, includeFontPadding: false },
        center && { textAlign: 'center' },
        style,
      ]}>
      {children}
    </RNText>
  );
}
