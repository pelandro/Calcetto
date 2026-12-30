import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme';

/** Un segmento per posto: pieno se confermato, tenue se c'e' un forse, vuoto se libero. */
export function Slots({ going, maybe, max }: { going: number; maybe: number; max: number }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  return (
    <View
      accessible
      accessibilityLabel={`${Math.min(going, max)} confermati su ${max}, ${maybe} in forse`}
      style={{ flexDirection: 'row', gap: max > 16 ? 2 : 4 }}>
      {Array.from({ length: max }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.raised }}>
          {/* il posto preso si riempie da sinistra */}
          <Animated.View style={{ height: 8, borderRadius: 4, width: i < going ? '100%' : i < going + maybe ? '50%' : '0%', backgroundColor: i < going ? c.accentInk : c.dim, transitionProperty: ['width', 'backgroundColor'], transitionDuration: still ? 0 : 350 }} />
        </View>
      ))}
    </View>
  );
}
