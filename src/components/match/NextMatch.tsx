import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { isPolling, type Attendance } from '@/data/hooks';
import { currentLineup } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { fmtDay, fmtTime, splitDay } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { attendanceLine } from './attendance';
import { Pitch } from './Pitch';
import { RsvpButtons, YourTurn } from './Rsvp';
import { When } from './When';

/** La superficie della prossima partita, uguale in Home e nella convocazione: quando, dove, quanti siamo. */
export function MatchCard({ match, who, place, pitch, children }: { match: Match; who: Attendance; place: ReactNode; pitch?: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  const polling = isPolling(match);
  return (
    <View style={[styles.card, { backgroundColor: c.surface }]}>
      <View style={styles.text}>{polling ? <DateOptions match={match} /> : <When iso={match.starts_at} />}{place}</View>
      {!polling && pitch}
      {!polling && <Text v="strong" style={styles.text}>{attendanceLine(who, match)}</Text>}
      {children}
    </View>
  );
}

/** Finche' la data e' da scegliere, al posto di giorno e ora ci sono le proposte. */
function DateOptions({ match }: { match: Match }) {
  return (
    <View style={{ gap: 4, paddingBottom: 4 }}>
      <Text v="title">Quando si gioca?</Text>
      {match.date_options!.map((d) => <Text key={d} v="label">{fmtDay(d)} alle {fmtTime(d)}</Text>)}
    </View>
  );
}

/** Lista d'attesa: detta solo a chi ci sta dentro. */
export const Waiting = ({ who }: { who: Attendance }) =>
  who.mine?.waitlisted ? <Text v="small" tone="dim" style={styles.text}>Sei in lista d&apos;attesa. Se si libera un posto entri da solo e ti avvisiamo.</Text> : null;

/** La tua risposta alla convocazione. Con la data da decidere si vota la data. */
export function Answer({ match, who }: { match: Match; who: Attendance }) {
  if (isPolling(match)) return <Button testID="vote-date" title="Di' quando puoi" onPress={() => router.push(`/match/${match.id}/dates`)} />;
  return (
    <View style={{ gap: 10 }}>
      {!who.mine?.response && <YourTurn>Tocca a te: ci sei?</YourTurn>}
      <RsvpButtons matchId={match.id} value={who.mine?.response ?? null} />
      <Waiting who={who} />
    </View>
  );
}

/** La prossima partita: quando, dove, quanti siamo, e la tua risposta. */
export function NextMatch({ match, who }: { match: Match; who: Attendance }) {
  const { c } = useTheme();
  const { skills } = useLeagueData();
  const { lineup, published } = currentLineup(match, who.squad, skills);
  const [, day] = splitDay(match.starts_at, new Date(useNow()));
  const open = () => router.push(`/match/${match.id}`);
  return (
    <Pressable accessible={false} onPress={open} style={({ pressed }) => pressed && { opacity: 0.9 }}>
      <MatchCard
        match={match}
        who={who}
        // fra di noi le squadre casuali farebbero solo discutere: il campo arriva quando qualcuno le pubblica
        pitch={match.internal && !published ? null : <Pitch small lineup={lineup} maybe={who.maybe.length} />}
        place={
          <Pressable testID="next-match" accessibilityRole="button" accessibilityLabel={`Apri la partita di ${fmtDay(match.starts_at)}`} onPress={open} style={styles.place}>
            <Text tone="dim" numberOfLines={2} style={{ flex: 1 }}>{isPolling(match) ? match.venue : `${day}, ${match.venue}`}</Text>
            <Icon name="right" size={20} color={c.dim} />
          </Pressable>
        }>
        <Answer match={match} who={who} />
      </MatchCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.surface, padding: 12, paddingTop: 18, gap: 14 },
  text: { paddingHorizontal: 8, gap: 2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
});
