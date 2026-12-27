import { View } from 'react-native';
import { useTheme } from '@/theme';

/** Un trattino per posto: pieno se confermato, a meta' se c'e' un forse, vuoto se libero. */
export function Slots({ going, maybe, max }: { going: number; maybe: number; max: number }) {
  const { c } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${Math.min(going, max)} confermati su ${max}, ${maybe} in forse`}
      style={{ flexDirection: 'row', gap: max > 16 ? 2 : 4 }}>
      {Array.from({ length: max }, (_, i) => {
        const full = i < going;
        const half = !full && i < going + maybe;
        return (
          <View key={i} style={{ flex: 1, height: 10, borderRadius: 3, overflow: 'hidden', backgroundColor: c.raised }}>
            {(full || half) && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: full ? 10 : 4, backgroundColor: full ? c.accentInk : c.dim }} />}
          </View>
        );
      })}
    </View>
  );
}
