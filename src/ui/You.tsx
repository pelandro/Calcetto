import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Segna la propria riga in un elenco. Non e' blu: il blu vuol dire "si tocca". */
export function You() {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.accent, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text v="tiny" allowFontScaling={false} style={{ color: c.onAccent }}>Tu</Text>
    </View>
  );
}
