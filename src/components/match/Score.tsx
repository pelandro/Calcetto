import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Match } from '@/domain/types';
import { font, useTheme } from '@/theme';
import { Num, NUM_LINE } from '@/ui/Num';
import { Text } from '@/ui/Text';

type Played = Pick<Match, 'team_a_name' | 'team_b_name' | 'score_a' | 'score_b'>;

/** Pallino con il colore della squadra: chiari e scuri, come le maglie che ognuno porta da casa. */
export function TeamDot({ side, size = 13 }: { side: 'A' | 'B'; size?: number }) {
  const { c } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: side === 'A' ? c.chalkStrong : c.dim, backgroundColor: side === 'A' ? c.teamA : c.teamB }} />;
}

const BODY = 'M70 10Q100 30 130 10L168 25Q182 32 187 48L199 92L165 104L160 88L161 212Q100 222 39 212L40 88L35 104L1 92L13 48Q18 32 32 25Z';
// chiara e scura restano tali in tutti e due i temi: cambia solo il bordo, per staccarle dal fondo
const TEAM = { A: { fill: '#FFFFFF', ink: '#12151B', seam: '#B9C1CC' }, B: { fill: '#1A1E26', ink: '#FFFFFF', seam: '#69727F' } } as const;

/** La maglia di una squadra con i gol sulla schiena. */
export function TeamShirt({ side, goals, name, width, testID }: { side: 'A' | 'B'; goals: number; name?: string; width: number; testID?: string }) {
  const t = TEAM[side];
  const size = width * (name ? 0.68 : 0.74) * (goals > 9 ? 0.86 : 1);
  const label = name ? Math.min(width * 0.088, (width * 0.56) / (name.length * 0.56)) : 0;
  return (
    <View style={{ width, height: width * 1.1 }}>
      <Svg width={width} height={width * 1.1} viewBox="0 0 200 220" style={StyleSheet.absoluteFill}>
        <Path d={BODY} fill={t.fill} stroke={t.seam} strokeWidth={width < 100 ? 3 : 2} strokeLinejoin="round" />
        <Path d="M71 11Q100 31 129 11" fill="none" stroke={t.seam} strokeWidth={7} />
        <Path d="M40 88Q38 60 48 34M160 88Q162 60 152 34" fill="none" stroke={t.seam} strokeWidth={1.5} />
      </Svg>
      {!!name && <Text allowFontScaling={false} numberOfLines={1} center style={[styles.on, { top: width * 0.2, fontFamily: font.semibold, fontSize: label, lineHeight: label * 1.35, color: t.ink }]}>{name}</Text>}
      <Text testID={testID} allowFontScaling={false} center style={[styles.on, { top: width * (name ? 0.61 : 0.56) - (size * NUM_LINE) / 2, fontFamily: font.numberBold, fontSize: size, lineHeight: size * NUM_LINE, letterSpacing: 0, color: t.ink, includeFontPadding: false }]}>{goals}</Text>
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
  return (
    <View accessible accessibilityLabel={spoken(match)} style={styles.row}>
      <View style={styles.side}><TeamDot side="A" /><Text v="small" tone="dim" numberOfLines={1} style={{ flexShrink: 1 }}>{match.team_a_name}</Text></View>
      <Num bold size={32}>{match.score_a ?? 0}–{match.score_b ?? 0}</Num>
      <View style={[styles.side, { justifyContent: 'flex-end' }]}><Text v="small" tone="dim" numberOfLines={1} style={{ flexShrink: 1 }}>{match.team_b_name}</Text><TeamDot side="B" /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  on: { position: 'absolute', left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
});
