import { Text as RNText, type TextProps } from 'react-native';
import { type as typeScale, useTheme, type Colors } from '@/theme';

type Variant = keyof typeof typeScale;
type Tone = 'text' | 'dim' | 'faint' | 'accentInk' | 'good' | 'onAccent' | 'onPrimary' | 'onHighlight' | 'warm' | 'danger';

export interface Props extends TextProps {
  v?: Variant;
  tone?: Tone;
  center?: boolean;
  /** Cifre incolonnate: tabelle, punteggi, voti. */
  tabular?: boolean;
}

const HEADINGS = new Set<Variant>(['title', 'heading']);
const LARGE = new Set<Variant>(['hero', 'title', 'heading']);

export function Text({ v = 'body', tone = 'text', center, tabular, style, ...rest }: Props) {
  const { c } = useTheme();
  return (
    <RNText
      accessibilityRole={HEADINGS.has(v) ? 'header' : undefined}
      // i titoli condensati sono gia' grandi: li lasciamo crescere, ma non oltre lo schermo
      maxFontSizeMultiplier={LARGE.has(v) ? 1.3 : 1.7}
      {...rest}
      style={[
        typeScale[v],
        { color: c[tone as keyof Colors] },
        center && { textAlign: 'center' },
        // da sole e in grande, le cifre incolonnate sembrano staccate
        tabular && !LARGE.has(v) && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}
