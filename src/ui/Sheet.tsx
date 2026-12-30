import type { ReactNode } from 'react';
import { Platform, ScrollView, useWindowDimensions } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Text } from './Text';

/**
 * Contenuto di un pannello dal basso: alto quanto serve, e quando non ci sta nello schermo si scorre.
 * Lo ScrollView deve restare la radice della schermata: e' li' che iOS e Android lo cercano.
 */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // su Android il pannello non sale oltre lo schermo: con la tastiera aperta si accorcia, cosi' ci sta sopra
  const keyboard = useKeyboardState((k) => (Platform.OS === 'android' && k.isVisible ? k.height : 0));
  return (
    <ScrollView
      // almeno 40 in cima anche offline, quando il margine della fotocamera e' gia' preso dall'avviso
      style={{ flexGrow: 0, maxHeight: height - Math.max(insets.top, 40) - 24 - keyboard, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 20, gap: 18 }}
      alwaysBounceVertical={false}
      // con la tastiera aperta i tasti rispondono al primo tocco; su iOS il fondo del pannello resta raggiungibile
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      // serve ad Android per scorrere dentro il pannello invece di trascinarlo
      nestedScrollEnabled>
      <Text v="title">{title}</Text>
      {children}
    </ScrollView>
  );
}
