import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { font } from '@/theme';
import { useToast } from '@/ui/feedback';
import { onPitch, PitchImage } from '../PitchImage';

const W = 360;
const H = 450;

/**
 * Immagine da mandare nel gruppo: 1080x1350, sempre sullo stesso sfondo qualunque sia il tema.
 * Sta montata fuori schermo cosi' foto e caratteri sono gia' caricati quando si preme Condividi.
 */
export function useShareImage(content: ReactNode, caption: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1350, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = 'ognissanti.png';
        a.click();
      } else await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Condividi la carta' });
    } catch {
      toast('Non sono riuscito a creare l\'immagine. Riprova.', 'error');
    }
    setBusy(false);
  };

  const frame = (
    <View style={styles.off} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View ref={ref} collapsable={false} style={{ width: W, height: H, backgroundColor: '#123A9C', alignItems: 'center', justifyContent: 'center' }}>
        <PitchImage />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5, 18, 66, 0.35)' }]} />
        {content}
        <View style={styles.foot}>
          <Text allowFontScaling={false} style={{ fontFamily: font.semibold, fontSize: 16, color: onPitch.text }}>Ognissanti FC</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12, color: onPitch.dim, flexShrink: 1 }}>{caption}</Text>
        </View>
      </View>
    </View>
  );
  return { frame, share: () => void share(), busy };
}

const styles = StyleSheet.create({
  off: { position: 'absolute', left: -4000, top: 0, pointerEvents: 'none' },
  foot: { position: 'absolute', left: 28, right: 28, bottom: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 },
});
