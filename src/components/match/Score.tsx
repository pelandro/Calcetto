import { useEffect, useId, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { Foliage } from '@/components/club/Foliage';
import type { Match } from '@/domain/types';
import { club, font } from '@/theme';
import { Num, NUM_LINE } from '@/ui/Num';
import { Text } from '@/ui/Text';

type Played = Pick<Match, 'team_a_name' | 'team_b_name' | 'score_a' | 'score_b'>;

/** Noi in granata e oro, gli altri in grigio. */
export const teamColor = (side: 'A' | 'B') => (side === 'A' ? { backgroundColor: club.maroon, borderColor: club.gold } : { backgroundColor: club.rival, borderColor: club.rival });

/** Pallino con il colore della squadra, accanto al nome. */
export const TeamDot = ({ side, size = 13 }: { side: 'A' | 'B'; size?: number }) => <View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2 }, teamColor(side)]} />;

const BODY = 'M70 10Q100 30 130 10L168 25Q182 32 187 48L199 92L165 104L160 88L161 212Q100 222 39 212L40 88L35 104L1 92L13 48Q18 32 32 25Z';
const CUFFS = 'M2.5 86L36.5 98M197.5 86L163.5 98';
const NECK = 'M70 10Q100 30 130 10';

/** La maglia di una squadra con i gol sulla schiena: la nostra e' quella vera, bianca con le foglie d'oro. */
export function TeamShirt({ side, goals, name, width, testID }: { side: 'A' | 'B'; goals: number; name?: string; width: number; testID?: string }) {
  const id = useId().replace(/\W/g, '');
  const us = side === 'A';
  const ink = us ? club.maroon : '#FFFFFF';
  const small = width < 100;
  const k = width / 200;
  const size = width * (name ? 0.64 : 0.7) * (goals > 9 ? 0.86 : 1);
  const label = name ? Math.min(width * 0.088, (width * 0.56) / (name.length * 0.56)) : 0;
  // meta' delle foglie resta sotto l'orlo, cosi' salgono di fianco al numero senza coprirlo
  const leaves = { w: 150, sunk: 44 };
  // a ogni gol segnato il numero ha un sussulto
  const pop = useSharedValue(1);
  const before = useRef(goals);
  useEffect(() => {
    if (before.current !== goals) pop.value = withSequence(withTiming(1.22, { duration: 110 }), withTiming(1, { duration: 170 }));
    before.current = goals;
  }, [goals, pop]);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <View style={{ width, height: width * 1.1 }}>
      <Svg width={width} height={width * 1.1} viewBox="0 0 200 220" style={StyleSheet.absoluteFill}>
        <Defs><ClipPath id={id}><Path d={BODY} /></ClipPath></Defs>
        <Path d={BODY} fill={us ? club.white : club.rival} />
        <G clipPath={`url(#${id})`}>
          {us && !small && [52, 68, 84, 100, 116, 132, 148].map((x) => <Path key={x} d={`M${x} 0V220`} stroke="#E9DCC3" strokeWidth={1.2} />)}
          <Path d={CUFFS} stroke={us ? club.maroon : '#4A525E'} strokeWidth={us ? 12 : 9} />
          {us && <Path d={CUFFS} stroke={club.gold} strokeWidth={3} />}
          <Path d={NECK} fill="none" stroke={us ? club.maroon : '#4A525E'} strokeWidth={us ? 18 : 13} />
          {us && <Path d={NECK} fill="none" stroke={club.gold} strokeWidth={4} />}
          <Path d="M40 88Q38 60 48 34M160 88Q162 60 152 34" fill="none" stroke={us ? club.gold : '#7B8492'} strokeWidth={small ? 2.5 : 1.5} />
        </G>
        <Path d={BODY} fill="none" stroke={us ? '#CDBB98' : '#7B8492'} strokeWidth={small ? 3 : 2} strokeLinejoin="round" />
      </Svg>
      {us && (
        <View style={{ position: 'absolute', left: 40.5 * k, width: 119.5 * k, bottom: 7 * k, height: 90 * k, overflow: 'hidden', borderBottomLeftRadius: 3 * k, borderBottomRightRadius: 3 * k }}>
          <Foliage width={leaves.w * k} style={{ position: 'absolute', left: -8 * k, bottom: -leaves.sunk * k }} />
        </View>
      )}
      {!!name && <Text allowFontScaling={false} numberOfLines={1} center style={[styles.on, { top: width * 0.18, fontFamily: font.semibold, fontSize: label, lineHeight: label * 1.35, color: ink }]}>{name}</Text>}
      <Animated.View style={[styles.on, { top: width * (name ? 0.545 : 0.5) - (size * NUM_LINE) / 2 }, popped]}>
        <Text testID={testID} allowFontScaling={false} center style={{ fontFamily: font.numberBold, fontSize: size, lineHeight: size * NUM_LINE, letterSpacing: 0, color: ink, includeFontPadding: false }}>{goals}</Text>
      </Animated.View>
    </View>
  );
}

const spoken = (m: Played) => `${m.team_a_name} ${m.score_a ?? 0}, ${m.team_b_name} ${m.score_b ?? 0}`;

/** Il risultato sulle due maglie. I nomi stanno sulla schiena solo quando c'e' posto per leggerli. */
export function ShirtScore({ match, width }: { match: Played; width: number }) {
  const names = width >= 130;
  return (
    <View accessible accessibilityLabel={spoken(match)} style={{ flexDirection: 'row', justifyContent: 'center', gap: width * 0.08 }}>
      <TeamShirt side="A" goals={match.score_a ?? 0} name={names ? match.team_a_name : undefined} width={width} />
      <TeamShirt side="B" goals={match.score_b ?? 0} name={names ? match.team_b_name : undefined} width={width} />
    </View>
  );
}

/** Il risultato su una riga, per gli elenchi. */
export function Score({ match }: { match: Played }) {
  const narrow = useWindowDimensions().width < 360;
  return (
    <View accessible accessibilityLabel={spoken(match)} style={[styles.row, narrow && { gap: 8 }]}>
      {/* la nostra parte prende quanto serve («Noi»), il resto e' degli avversari, il cui nome e' lungo: se non basta va a capo */}
      <View style={[styles.side, styles.ours]}><TeamDot side="A" /><Text v="small" tone="dim" numberOfLines={2} style={{ flexShrink: 1 }}>{match.team_a_name}</Text></View>
      <Num bold size={narrow ? 28 : 32}>{match.score_a ?? 0}–{match.score_b ?? 0}</Num>
      <View style={[styles.side, styles.theirs]}><Text v="small" tone="dim" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, textAlign: 'right' }}>{match.team_b_name}</Text><TeamDot side="B" /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  on: { position: 'absolute', left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  side: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ours: { flexShrink: 1, maxWidth: '40%' },
  theirs: { flex: 1, justifyContent: 'flex-end' },
});
