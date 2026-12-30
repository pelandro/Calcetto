import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { cardName, nextLevel } from '@/domain/cards';
import type { CardStyle, Xp } from '@/domain/types';
import { fmtXp, progressOf, shownOverall, toOverall, XP_PER_POINT, xpLines } from '@/domain/xp';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** Quanto manca al prossimo punto; se quel punto porta una maglia nuova, si dice quale. */
export function missingXp(overall: number, style?: CardStyle): string {
  const { missing, next } = progressOf(overall);
  if (missing === null) return 'Più su non si va';
  const level = nextLevel(overall);
  return `${missing} XP ${level?.from === next ? `alla carta «${cardName(level.kind, style)}»` : toOverall(next)}`;
}

/** La barra verso il prossimo punto di Overall. Con `from` si riempie da dov'era prima della partita. */
export function XpBar({ overall, from, style, delay = 0 }: { overall: number; from?: number; style?: CardStyle; delay?: number }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const share = progressOf(overall).have / XP_PER_POINT;
  const start = from === undefined || still ? share : shownOverall(from) === shownOverall(overall) ? progressOf(from).have / XP_PER_POINT : 0;
  const fill = useSharedValue(start);
  useEffect(() => { fill.value = withDelay(delay, withTiming(share, { duration: 700 })); }, [fill, share, delay]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const text = missingXp(overall, style);
  return (
    <View accessible accessibilityLabel={text} style={{ gap: 6 }}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.raised, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: c.accentInk }, bar]} />
      </View>
      <Text v="small" tone="dim">{text}</Text>
    </View>
  );
}

/** Gli XP di una partita, voce per voce. */
export function XpLines({ xp, rating, before, delay }: { xp: Xp; rating: number; before: number; /** Se c'e', le voci entrano una alla volta da questo momento. */ delay?: number }) {
  return (
    <View style={{ gap: 6 }}>
      {xpLines(xp, rating, before).map((l, i) => (
        <Animated.View key={l.label} accessible entering={delay === undefined ? undefined : FadeInDown.delay(delay + i * 90).duration(300)} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text tone="dim" style={{ flexShrink: 1 }}>{l.label}</Text>
          <Text v="strong" tone={l.value < 0 ? 'warm' : 'text'} tabular>{fmtXp(l.value).replace(' XP', '')}</Text>
        </Animated.View>
      ))}
    </View>
  );
}
