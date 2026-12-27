import { StyleSheet, View } from 'react-native';
import type { Match } from '@/domain/types';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** Quadratino con il colore della squadra: chiari e scuri, come le maglie che ognuno porta da casa. */
export function TeamDot({ side, size = 13 }: { side: 'A' | 'B'; size?: number }) {
  const { c } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: side === 'A' ? c.chalkStrong : c.dim, backgroundColor: side === 'A' ? c.teamA : c.teamB }} />;
}

export function Score({ match, big }: { match: Pick<Match, 'team_a_name' | 'team_b_name' | 'score_a' | 'score_b'>; big?: boolean }) {
  const size = big ? { fontSize: 76, lineHeight: 84, letterSpacing: -3 } : { fontSize: 27, lineHeight: 32, letterSpacing: -0.5 };
  const a = match.score_a ?? 0;
  const b = match.score_b ?? 0;
  return (
    <View
      accessible
      accessibilityLabel={`${match.team_a_name} ${a}, ${match.team_b_name} ${b}`}
      style={styles.row}>
      <View style={[styles.side, big && { alignItems: 'center' }]}>
        <View style={styles.name}><TeamDot side="A" /><Text v={big ? 'strong' : 'small'} tone={big ? 'text' : 'dim'} numberOfLines={1}>{match.team_a_name}</Text></View>
        {big && <Text v="hero" tabular style={[size, a < b && { opacity: 0.55 }]}>{a}</Text>}
      </View>
      {!big && <Text v="hero" tabular style={size}>{a}<Text v="hero" tone="faint" style={size}>-</Text>{b}</Text>}
      <View style={[styles.side, { alignItems: big ? 'center' : 'flex-end' }]}>
        <View style={styles.name}>{big && <TeamDot side="B" />}<Text v={big ? 'strong' : 'small'} tone={big ? 'text' : 'dim'} numberOfLines={1}>{match.team_b_name}</Text>{!big && <TeamDot side="B" />}</View>
        {big && <Text v="hero" tabular style={[size, b < a && { opacity: 0.55 }]}>{b}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  side: { flex: 1 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%' },
});
