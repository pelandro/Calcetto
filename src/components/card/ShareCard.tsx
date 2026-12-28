import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { font } from '@/theme';
import { useToast } from '@/ui/feedback';
import { CLUB_TONES, ClubBackdrop } from '../club/ClubBackdrop';
import { Crest } from '../club/Crest';

/** Larghezza di progetto: l'immagine esce tre volte tanto, 1080 punti. */
export const SHARE_W = 360;
const SETTLE = 600;

/**
 * Immagine da mandare nel gruppo, sulla maglia nera di Ognissanti qualunque sia il tema.
 * Si monta fuori schermo solo alla prima condivisione: tenerla sempre pronta raddoppiava il lavoro di ogni schermata.
 * Prima di fotografarla si aspetta che disegni e foto (gia' in memoria, perche' a schermo ci sono) siano arrivati.
 */
export function useShareImage(content: ReactNode, { caption, title, height = 450 }: { caption: string; title: string; height?: number }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!mounted) {
        setMounted(true);
        await new Promise((done) => setTimeout(done, SETTLE));
      }
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: SHARE_W * 3, height: height * 3, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = 'ognissanti.png';
        a.click();
      } else await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
    } catch {
      toast('Non sono riuscito a creare l\'immagine. Riprova.', 'error');
    }
    setBusy(false);
  };

  const { ink, dim } = CLUB_TONES.black;
  const frame = mounted && (
    <View style={styles.off} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View ref={ref} collapsable={false} style={{ width: SHARE_W, height, overflow: 'hidden' }}>
        <ClubBackdrop width={SHARE_W} height={height} leaves={0.6} />
        <View style={styles.head}>
          <Crest height={52} />
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} style={{ fontFamily: font.semibold, fontSize: 17, lineHeight: 22, color: ink }}>Ognissanti FC</Text>
            <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12.5, lineHeight: 17, color: dim }}>{caption}</Text>
          </View>
        </View>
        <View style={styles.body}>{content}</View>
      </View>
    </View>
  );
  return { frame, share: () => void share(), busy };
}

const styles = StyleSheet.create({
  off: { position: 'absolute', left: -4000, top: 0, pointerEvents: 'none' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 18 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 14 },
});
