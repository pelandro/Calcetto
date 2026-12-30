import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerCard } from '@/components/card/PlayerCard';
import { onPitch, PitchImage } from '@/components/PitchImage';
import type { Stats } from '@/domain/types';
import { pendingInvite } from '@/state/invite';
import { club, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

const EXAMPLE = { rated: 20, overall: 81, avg_rating: 8.1, goals: 52, assists: 37, played: 78, mvps: 14 } as Stats;

export default function Welcome() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width, height } = useWindowDimensions();
  const [invited, setInvited] = useState(false);
  useEffect(() => void pendingInvite().then((v) => setInvited(!!v)), []);
  // su schermi bassi restano titolo e pallone, con il titolo stretto a sinistra per non finirci sopra
  const low = height < 640;
  const size = low ? 28 : Math.min(44, (width - 48) / 7.6);
  const cardW = Math.min(width * 0.44, height * 0.24, 230);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* sulla foto ora e batteria si leggono solo chiare; le schermate dopo tornano al tema */}
      {focused && <StatusBar style="light" />}
      <View style={[styles.pitch, { paddingTop: insets.top + (low ? 16 : 28) }]}>
        <PitchImage />
        <Text v="hero" maxFontSizeMultiplier={1.15} style={[{ color: onPitch.text, maxWidth: low ? 190 : 480 }, { fontSize: size, lineHeight: size * 1.12 }]}>La partita finisce negli spogliatoi</Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flex: 1, justifyContent: 'center' }}>
          {!low && <Rise>
            <PlayerCard compact width={cardW} card={{ kind: 'scacchi', reason: 'La tua carta' }} stats={EXAMPLE} player={{ name: 'Tu', role: 'CEN', tag: null, age: null, foot: null, avatarUrl: undefined, number: 10 }} />
          </Rise>}
        </View>
      </View>
      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Text tone="dim">Vi trovate, giocate, vi date i voti. Ognissanti FC tiene il conto e fa crescere la tua carta.</Text>
        {invited && <Text v="smallStrong" tone="accentInk">Il tuo invito è salvato: entri nella lega appena hai un account.</Text>}
        <View style={{ gap: 4, marginTop: 8 }}>
          <Button testID="to-sign-up" title="Crea il tuo account" onPress={() => router.push('/sign-up')} />
          <Button testID="to-sign-in" kind="plain" title="Ho già un account" onPress={() => router.push('/sign-in')} />
        </View>
      </View>
    </View>
  );
}

function Rise({ children }: { children: React.ReactNode }) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.value = withDelay(200, withSpring(1, { damping: 15, stiffness: 90 }));
  }, [t, still]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 2),
    transform: [{ translateY: 60 * (1 - t.value) }, { rotate: `${-7 * t.value}deg` }],
  }));
  return <Animated.View style={[{ alignSelf: 'flex-start', marginLeft: 6 }, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  pitch: { flex: 1, paddingHorizontal: 24, paddingBottom: 12, gap: 16, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', backgroundColor: club.maroonDeep },
  panel: { paddingHorizontal: 24, paddingTop: 22, gap: 8, width: '100%', maxWidth: 528, alignSelf: 'center' },
});
