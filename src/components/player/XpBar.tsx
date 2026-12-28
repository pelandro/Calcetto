import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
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
export function XpBar({ overall, from, style }: { overall: number; from?: number; style?: CardStyle }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const share = progressOf(overall).have / XP_PER_POINT;
  const start = from === undefined || still ? share : shownOverall(from) === shownOverall(overall) ? progressOf(from).have / XP_PER_POINT : 0;
  const fill = useSharedValue(start);
  useEffect(() => { fill.value = withTiming(share, { duration: 700 }); }, [fill, share]);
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
export function XpLines({ xp, rating, before }: { xp: Xp; rating: number; before: number }) {
  return (
    <View style={{ gap: 6 }}>
      {xpLines(xp, rating, before).map((l) => (
        <View key={l.label} accessible style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text tone="dim" style={{ flexShrink: 1 }}>{l.label}</Text>
          <Text v="strong" tone={l.value < 0 ? 'warm' : 'text'} tabular>{fmtXp(l.value).replace(' XP', '')}</Text>
        </View>
      ))}
    </View>
  );
}
