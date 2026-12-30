import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { club } from '@/theme';

const COLORS = [club.gold, club.goldLight, club.maroon, club.white, club.gold];
const PIECES = 48;
/** Numeri fra 0 e 1 sempre uguali per lo stesso pezzo: la pioggia non cambia se la schermata si ridisegna. */
const spread = (i: number, salt: number) => Math.abs((Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453) % 1);

/** Coriandoli granata e oro, una volta sola: per chi e' stato il migliore in campo. */
export function Confetti() {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(200, withTiming(1, { duration: 2600, easing: Easing.linear })); }, [t]);
  const pieces = useMemo(() => Array.from({ length: PIECES }, (_, i) => ({
    x: spread(i, 1) * width,
    drop: height * (0.45 + spread(i, 2) * 0.55),
    wait: spread(i, 3) * 0.3,
    sway: (spread(i, 4) - 0.5) * 120,
    turns: 1 + spread(i, 5) * 3,
    size: 7 + spread(i, 6) * 6,
    color: COLORS[i % COLORS.length],
  })), [width, height]);
  if (still) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', overflow: 'hidden' }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {pieces.map((p, i) => <Piece key={i} p={p} t={t} />)}
    </View>
  );
}

function Piece({ p, t }: { p: { x: number; drop: number; wait: number; sway: number; turns: number; size: number; color: string }; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const k = Math.max(0, Math.min(1, (t.value - p.wait) / (1 - p.wait)));
    return {
      opacity: k <= 0 ? 0 : k > 0.75 ? (1 - k) * 4 : 1,
      transform: [
        { translateX: p.x + Math.sin(k * Math.PI * 2) * p.sway },
        { translateY: -20 + k * p.drop },
        { rotate: `${k * p.turns * 360}deg` },
        { scaleX: Math.cos(k * p.turns * Math.PI * 4) },
      ],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: p.size, height: p.size * 0.55, borderRadius: 1.5, backgroundColor: p.color }, style]} />;
}
