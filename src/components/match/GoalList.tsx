import { View } from 'react-native';
import type { Goal, Match, RosterEntry, Side } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/icons';
import { Text } from '@/ui/Text';

/**
 * Marcatori e assist: i nostri in elenco, oppure le due squadre a fronte se dei nostri hanno segnato anche di la'. Niente cronologia: i gol si inseriscono a partita finita
 * e l'ordine in cui sono caduti non lo sa nessuno.
 */
export function GoalList({ goals, roster, match }: { goals: Goal[]; roster: RosterEntry[]; match: Match }) {
  // degli avversari non si chiede chi ha segnato: conta solo se manca l'autore di un gol nostro (fra di noi, di tutti)
  const unsigned = (s: Side) => Math.max(0, ((s === 'A' ? match.score_a : match.score_b) ?? 0) - goals.filter((g) => g.team === s).length);
  const missing = unsigned('A') + (match.internal ? unsigned('B') : 0);
  // gli assist di un gol senza marcatore stanno accanto agli altri
  const extra = (s: Side) => roster.filter((r) => r.played && r.team === s).flatMap((r) => Array.from({ length: r.extra_assists ?? 0 }, () => r.member_id));
  const side = (s: Side) => {
    const own = goals.filter((g) => g.team === s);
    return {
      scorers: tally(own.filter((g) => !g.own_goal).map((g) => g.scorer_id)),
      assists: tally([...own.flatMap((g) => g.assist_id ?? []), ...extra(s)]),
      ownGoals: tally(own.filter((g) => g.own_goal).map((g) => g.scorer_id)),
    };
  };
  const a = side('A');
  const b = side('B');
  const alone = !match.internal && !goals.some((g) => g.team === 'B') && !extra('B').length;
  return (
    <View style={{ gap: alone ? 12 : 18 }}>
      <Pair icon="ball" label="gol" alone={alone} a={a.scorers} b={b.scorers} />
      <Pair icon="boot" label="assist" alone={alone} a={a.assists} b={b.assists} />
      <Pair icon="ball" label="autogol" alone={alone} a={a.ownGoals} b={b.ownGoals} />
      {missing > 0 && <Text v="small" tone="dim" center={!alone}>{match.internal ? (missing === 1 ? 'Un gol senza autore' : `${missing} gol senza autore`) : missing === 1 ? 'Un nostro gol senza autore' : `${missing} gol nostri senza autore`}</Text>}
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
function Pair({ icon, label, a, b, alone }: { icon: IconName; label: 'gol' | 'assist' | 'autogol'; a: Tally; b: Tally; alone: boolean }) {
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
  const mark = <View style={{ width: alone ? 22 : 34, alignItems: 'center', paddingTop: 1 }}><Icon name={icon} size={20} color={label === 'autogol' ? c.warm : main ? c.accentInk : c.dim} /></View>;
  if (alone) return <View style={{ flexDirection: 'row', gap: 12 }}>{mark}{column(a, false)}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {column(a, false)}
      {mark}
      {column(b, true)}
    </View>
  );
}
