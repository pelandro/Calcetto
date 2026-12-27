import { View } from 'react-native';
import { useTheme } from '@/theme';

/** Un segmento per posto: pieno se confermato, tenue se c'e' un forse, vuoto se libero. */
export function Slots({ going, maybe, max, onImage }: { going: number; maybe: number; max: number; onImage?: boolean }) {
  const { c } = useTheme();
  const full = onImage ? c.accent : c.accentInk;
  const empty = onImage ? 'rgba(255, 255, 255, 0.24)' : c.raised;
  return (
    <View
      accessible
      accessibilityLabel={`${Math.min(going, max)} confermati su ${max}, ${maybe} in forse`}
      style={{ flexDirection: 'row', gap: max > 16 ? 2 : 4 }}>
      {Array.from({ length: max }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: empty }}>
          {i < going + maybe && <View style={{ flex: 1, width: i < going ? '100%' : '50%', borderRadius: 4, backgroundColor: i < going ? full : onImage ? '#FFFFFF' : c.dim }} />}
        </View>
      ))}
    </View>
  );
}
