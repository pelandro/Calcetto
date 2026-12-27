import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerCard } from '@/components/card/PlayerCard';
import type { CardKind } from '@/domain/cards';
import type { Role, Stats } from '@/domain/types';
import { pendingInvite } from '@/state/invite';
import { space, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

/** La stessa persona, tre momenti: dal cemento allo stadio. */
const STORY: { kind: CardKind; overall: number; role: Role; tilt: number; x: number; y: number; s: Partial<Stats> }[] = [
  { kind: 'cemento', overall: 58, role: 'CEN', tilt: -13, x: -0.27, y: 26, s: { avg_rating: 5.8, goals: 2, assists: 1, played: 6, mvps: 0 } },
  { kind: 'erba', overall: 72, role: 'CEN', tilt: 12, x: 0.27, y: 20, s: { avg_rating: 7.2, goals: 24, assists: 18, played: 41, mvps: 5 } },
  { kind: 'stadio', overall: 81, role: 'CEN', tilt: -1, x: 0, y: 0, s: { avg_rating: 8.1, goals: 52, assists: 37, played: 78, mvps: 14 } },
];

export default function Welcome() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(width * 0.52, height * 0.27, 230);
  const [invited, setInvited] = useState(false);
  useEffect(() => void pendingInvite().then((v) => setInvited(!!v)), []);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 20), paddingHorizontal: space.xl }}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: cardW * 1.7 }}>
        {STORY.map((s, i) => (
          <Fan key={s.kind} index={i} tilt={s.tilt} x={s.x * Math.min(width, 520)} y={s.y}>
            <PlayerCard width={cardW} card={{ kind: s.kind, reason: ['La prima stagione', 'La seconda', 'Adesso'][i] }} stats={{ rated: 20, overall: s.overall, ...s.s } as Stats} player={{ name: 'Tu', role: s.role, number: 8, avatarPath: null, avatarUrl: undefined }} />
          </Fan>
        ))}
      </View>
      <View style={{ gap: 10, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <Text v="hero">La partita finisce negli spogliatoi</Text>
        <Text tone="dim" style={{ marginBottom: 14 }}>
          Vi trovate, giocate, vi date i voti. Terzo Tempo tiene il conto e fa crescere la tua carta.
        </Text>
        {invited && <Text v="smallStrong" tone="accentInk">Il tuo invito è salvato: entri nella lega appena hai un account.</Text>}
        <Button testID="to-sign-up" title="Crea il tuo account" onPress={() => router.push('/sign-up')} />
        <Button testID="to-sign-in" kind="plain" title="Ho già un account" onPress={() => router.push('/sign-in')} />
      </View>
    </View>
  );
}

function Fan({ index, tilt, x, y, children }: { index: number; tilt: number; x: number; y: number; children: React.ReactNode }) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.value = withDelay(150 + index * 90, withSpring(1, { damping: 15, stiffness: 110 }));
  }, [t, index, still]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x * t.value }, { translateY: y * t.value }, { rotate: `${tilt * t.value}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute' }, style]}>{children}</Animated.View>;
}
