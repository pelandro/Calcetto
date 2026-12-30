// TEMPORANEO: il pannello com'era, per confronto.
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

export default function ProvaVecchio() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.bg, padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 20, gap: 18 }}>
      <Text v="title">Pannello vecchio</Text>
      {Array.from({ length: 30 }, (_, i) => <Text key={i}>Riga {i + 1}</Text>)}
      <Text v="strong">Fondo vecchio</Text>
    </View>
  );
}
