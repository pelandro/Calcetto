import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Contenuto di un pannello dal basso, alto quanto serve. */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.bg, padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 20, gap: 18 }}>
      <Text v="title">{title}</Text>
      {children}
    </View>
  );
}
