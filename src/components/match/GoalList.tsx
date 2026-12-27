import { View } from 'react-native';
import type { Goal, Match, Side } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

/**
 * Marcatori e assist per squadra. Niente cronologia: i gol si inseriscono a partita finita
 * e l'ordine in cui sono caduti non lo sa nessuno.
 */
export function GoalList({ goals, match }: { goals: Goal[]; match: Match }) {
  const missing = (match.score_a ?? 0) + (match.score_b ?? 0) - goals.length;
  const side = (s: Side) => {
    const own = goals.filter((g) => g.team === s);
    return {
      scorers: tally(own.filter((g) => !g.own_goal).map((g) => g.scorer_id)),
      assists: tally(own.flatMap((g) => g.assist_id ?? [])),
      ownGoals: tally(own.filter((g) => g.own_goal).map((g) => g.scorer_id)),
    };
  };
  const a = side('A');
  const b = side('B');
  return (
    <View style={{ gap: 18 }}>
      <Pair icon="ball" label="gol" a={a.scorers} b={b.scorers} />
      <Pair icon="boot" label="assist" a={a.assists} b={b.assists} />
      <Pair icon="ball" label="autogol" a={a.ownGoals} b={b.ownGoals} />
      {missing > 0 && <Text v="small" tone="dim" center>{missing === 1 ? 'Un gol senza autore' : `${missing} gol senza autore`}</Text>}
    </View>
  );
}

type Tally = [id: string, n: number][];
function tally(ids: string[]): Tally {
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return [...m].sort((x, y) => y[1] - x[1]);
}

/** Una voce con le due squadre ai lati e l'icona sulla linea di meta' campo. */
function Pair({ icon, label, a, b }: { icon: IconName; label: 'gol' | 'assist' | 'autogol'; a: Tally; b: Tally }) {
  const { c } = useTheme();
  const { name } = useLeagueData();
  if (!a.length && !b.length) return null;
  const main = label === 'gol';
  const column = (list: Tally, right: boolean) => (
    <View style={{ flex: 1, gap: 4, alignItems: right ? 'flex-end' : 'flex-start' }}>
      {list.map(([id, n]) => (
        <Text key={id} v={main ? 'strong' : 'body'} tone={main ? 'text' : 'dim'} numberOfLines={1} accessibilityLabel={`${name(id)}, ${n} ${label}`}>
          {name(id)}{n > 1 ? ` ${n}` : ''}{label === 'autogol' ? ', autogol' : ''}
        </Text>
      ))}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {column(a, false)}
      <View style={{ width: 34, alignItems: 'center', paddingTop: 1 }}><Icon name={icon} size={20} color={label === 'autogol' ? c.warm : main ? c.accentInk : c.dim} /></View>
      {column(b, true)}
    </View>
  );
}
