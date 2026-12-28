import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Segna la propria riga in un elenco, in oro: non e' una cosa da toccare. */
export function You() {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.highlight, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text v="tiny" allowFontScaling={false} style={{ color: c.onHighlight }}>Tu</Text>
    </View>
  );
}
