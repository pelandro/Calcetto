import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';
import { reportError } from '@/lib/report';
import { palettes } from '@/theme/tokens';

/**
 * Al posto di una schermata bianca. Non usa niente del resto dell'app (tema, testi, caratteri):
 * potrebbe essere proprio quello ad aver ceduto.
 */
export function Crash({ error, retry }: ErrorBoundaryProps) {
  const c = palettes[useColorScheme() === 'dark' ? 'dark' : 'light'];
  useEffect(() => {
    void SplashScreen.hideAsync();
    void reportError(error);
  }, [error]);
  return (
    <View testID="crash" style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 28, gap: 16 }}>
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: 28, fontWeight: '600' }}>Qualcosa si è rotto</Text>
      <Text style={{ color: c.dim, fontSize: 16, lineHeight: 23 }}>I tuoi dati sono al sicuro e l&apos;errore è stato segnalato. Riprova; se succede ancora, chiudi e riapri l&apos;app.</Text>
      <Pressable testID="crash-retry" accessibilityRole="button" onPress={() => void retry()} style={({ pressed }) => ({ minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '600' }}>Riprova</Text>
      </Pressable>
    </View>
  );
}
