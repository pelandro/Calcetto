import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Attendance } from '@/data/hooks';
import type { Match } from '@/domain/types';
import { fmtDate, fmtDay } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { AvatarStack } from '@/ui/Avatar';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { Glass, onPitch, PitchHero } from '../PitchHero';
import { attendanceLine } from './attendance';
import { RsvpButtons } from './Rsvp';
import { Slots } from './Slots';
import { When } from './When';

/** La prossima partita: quando, dove, quanti siamo, e la tua risposta. */
export function NextMatch({ match, who }: { match: Match; who: Attendance }) {
  const { member } = useLeagueData();
  return (
    <PitchHero minHeight={420}>
      <Pressable testID="next-match" accessibilityRole="button" accessibilityLabel={`Apri la partita di ${fmtDay(match.starts_at)}`} onPress={() => router.push(`/match/${match.id}`)} style={({ pressed }) => [styles.top, pressed && { opacity: 0.8 }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <When iso={match.starts_at} color={onPitch.text} />
          <Text v="small" numberOfLines={2} style={{ color: onPitch.dim }}>{fmtDate(match.starts_at)}{'\n'}{match.venue}</Text>
        </View>
        <View style={styles.open}><Icon name="right" size={22} color="#12151B" /></View>
      </Pressable>
      <Glass>
        <Slots going={who.squad.length} maybe={who.maybe.length} max={match.max_players} onImage />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 }}>
          <Text v="smallStrong" style={{ flex: 1, color: onPitch.text }}>{attendanceLine(who, match.max_players, true)}</Text>
          {who.squad.length > 0 && <AvatarStack members={who.squad.map((r) => member(r.member_id))} max={5} size={28} />}
        </View>
        <RsvpButtons matchId={match.id} value={who.mine?.response ?? null} onImage />
        {who.mine?.waitlisted && <Text v="small" style={{ color: onPitch.dim }}>Sei in lista d&apos;attesa. Se si libera un posto entri da solo e ti avvisiamo.</Text>}
      </Glass>
    </PitchHero>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 12, paddingLeft: 10, paddingTop: 8 },
  open: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
