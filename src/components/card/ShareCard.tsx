import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { font } from '@/theme';
import { palettes } from '@/theme/tokens';
import { useToast } from '@/ui/feedback';

const W = 360;
const H = 450;

/**
 * Immagine da mandare nel gruppo: 1080x1350, sempre notturna qualunque sia il tema.
 * Sta montata fuori schermo cosi' foto e caratteri sono gia' caricati quando si preme Condividi.
 */
export function useShareImage(content: ReactNode, caption: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const c = palettes.dark;

  const share = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1350, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = 'terzo-tempo.png';
        a.click();
      } else await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Condividi la carta' });
    } catch {
      toast('Non sono riuscito a creare l\'immagine. Riprova.', 'error');
    }
    setBusy(false);
  };

  const frame = (
    <View style={styles.off} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View ref={ref} collapsable={false} style={{ width: W, height: H, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={W} height={H} style={{ position: 'absolute' }}>
          <Rect x={14} y={14} width={W - 28} height={H - 28} stroke={c.chalkStrong} strokeWidth={1.5} fill="none" opacity={0.5} />
          <Line x1={14} x2={W - 14} y1={H / 2} y2={H / 2} stroke={c.chalkStrong} strokeWidth={1.5} opacity={0.5} />
          <Circle cx={W / 2} cy={H / 2} r={128} stroke={c.chalkStrong} strokeWidth={1.5} fill="none" opacity={0.5} />
        </Svg>
        {content}
        <View style={styles.foot}>
          <Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: 19, color: c.accent }}>Terzo Tempo</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12, color: c.dim, flexShrink: 1 }}>{caption}</Text>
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
