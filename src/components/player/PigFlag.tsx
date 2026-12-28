import Svg, { Path, Rect } from 'react-native-svg';
import { RAINBOW } from '@/theme/tokens';
import { useTheme } from '@/theme';

/** La bandierina di chi ha preso il voto piu' basso: la tiene fino alla partita dopo. */
export function PigFlag({ size = 16 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {RAINBOW.map((color, i) => <Rect key={color} x={5} y={3 + i * 2.2} width={16} height={2.3} fill={color} />)}
      <Path d="M4 2.5V22" stroke={c.dim} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}
