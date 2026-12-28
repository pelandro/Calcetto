import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Attendance } from '@/data/hooks';
import { currentLineup } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { fmtDay, splitDay } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { radius, useTheme } from '@/theme';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { attendanceLine } from './attendance';
import { Pitch } from './Pitch';
import { RsvpButtons } from './Rsvp';
import { When } from './When';

/** La superficie della prossima partita, uguale in Home e nella convocazione: quando, dove, quanti siamo. */
export function MatchCard({ match, who, place, pitch, children }: { match: Match; who: Attendance; place: ReactNode; pitch?: ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: c.surface }]}>
      <View style={styles.text}><When iso={match.starts_at} />{place}</View>
      {pitch}
      <Text v="strong" style={styles.text}>{attendanceLine(who, match)}</Text>
      {children}
    </View>
  );
}

/** Lista d'attesa: detta solo a chi ci sta dentro. */
export const Waiting = ({ who }: { who: Attendance }) =>
  who.mine?.waitlisted ? <Text v="small" tone="dim" style={styles.text}>Sei in lista d&apos;attesa. Se si libera un posto entri da solo e ti avvisiamo.</Text> : null;

/** La prossima partita: quando, dove, quanti siamo, e la tua risposta. */
export function NextMatch({ match, who }: { match: Match; who: Attendance }) {
  const { c } = useTheme();
  const { skills } = useLeagueData();
  const { lineup } = currentLineup(match, who.squad, skills);
  const [, day] = splitDay(match.starts_at, new Date(useNow()));
  const open = () => router.push(`/match/${match.id}`);
  return (
    <Pressable accessible={false} onPress={open} style={({ pressed }) => pressed && { opacity: 0.9 }}>
      <MatchCard
        match={match}
        who={who}
        pitch={<Pitch small lineup={lineup} maybe={who.maybe.length} />}
        place={
          <Pressable testID="next-match" accessibilityRole="button" accessibilityLabel={`Apri la partita di ${fmtDay(match.starts_at)}`} onPress={open} style={styles.place}>
            <Text tone="dim" numberOfLines={2} style={{ flex: 1 }}>{day}, {match.venue}</Text>
            <Icon name="right" size={20} color={c.dim} />
          </Pressable>
        }>
        <RsvpButtons matchId={match.id} value={who.mine?.response ?? null} />
        <Waiting who={who} />
      </MatchCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.surface + 4, padding: 12, paddingTop: 18, gap: 14 },
  text: { paddingHorizontal: 8, gap: 2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
});
