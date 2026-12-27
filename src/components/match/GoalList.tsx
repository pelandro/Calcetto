import { View } from 'react-native';
import { runningScore } from '@/domain/result';
import type { Goal, Match } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { useTheme } from '@/theme';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';

/** La cronaca dei gol, ognuno dalla parte della squadra che ha segnato, col punteggio al centro. */
export function GoalList({ goals, match }: { goals: Goal[]; match: Match }) {
  const { c } = useTheme();
  const { name } = useLeagueData();
  const missing = (match.score_a ?? 0) + (match.score_b ?? 0) - goals.length;
  // con gol senza autore il parziale sarebbe inventato: si mostra solo se li abbiamo tutti
  const running = missing === 0 ? runningScore(goals) : null;
  return (
    <View style={{ gap: 10 }}>
      {goals.map((g, i) => {
        const text = (
          <View style={{ flex: 1, alignItems: g.team === 'A' ? 'flex-start' : 'flex-end' }}>
            <Text v="strong" numberOfLines={1}>{name(g.scorer_id)}</Text>
            {(g.assist_id || g.own_goal) && <Text v="small" tone="dim" numberOfLines={1}>{g.own_goal ? 'Autogol' : `Assist di ${name(g.assist_id)}`}</Text>}
          </View>
        );
        return (
          <View key={g.seq} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
            {g.team === 'A' ? text : <View style={{ flex: 1 }} />}
            <View style={{ width: 46, alignItems: 'center' }}>
              {running ? <Text v="label" tabular tone="dim">{running[i]}</Text> : <Icon name="ball" size={18} color={g.own_goal ? c.warm : c.dim} />}
            </View>
            {g.team === 'B' ? text : <View style={{ flex: 1 }} />}
          </View>
        );
      })}
      {missing > 0 && <Text v="small" tone="dim" center>{missing === 1 ? 'Un gol senza autore' : `${missing} gol senza autore`}</Text>}
    </View>
  );
}
