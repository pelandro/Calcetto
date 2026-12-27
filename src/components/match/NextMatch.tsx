import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { Attendance } from '@/data/hooks';
import type { Match } from '@/domain/types';
import { daysUntil, fmtDay, fmtTime, relativeDay } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useTheme } from '@/theme';
import { AvatarStack } from '@/ui/Avatar';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { Ticket } from '../Ticket';
import { attendanceLine } from './attendance';
import { RsvpButtons } from './Rsvp';
import { Slots } from './Slots';

/** La prossima partita, come un biglietto: quando, dove, quanti siamo, e la tua risposta. */
export function NextMatch({ match, who }: { match: Match; who: Attendance }) {
  const { c } = useTheme();
  const { member } = useLeagueData();
  const days = daysUntil(match.starts_at);
  const near = days >= 0 && days < 7;
  return (
    <Ticket>
      <Pressable testID="next-match" accessibilityRole="button" accessibilityLabel={`Apri la partita di ${fmtDay(match.starts_at)}`} onPress={() => router.push(`/match/${match.id}`)} style={{ gap: 16 }}>
        <View style={{ gap: 2 }}>
          <Text v="hero" numberOfLines={1} adjustsFontSizeToFit>{near ? relativeDay(match.starts_at) : fmtDay(match.starts_at)}, {fmtTime(match.starts_at)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="pin" size={15} color={c.dim} />
            <Text tone="dim" numberOfLines={1} style={{ flex: 1 }}>{match.venue}{near ? `, ${fmtDay(match.starts_at).toLowerCase()}` : ''}</Text>
          </View>
        </View>
        <View style={{ gap: 9 }}>
          <Slots going={who.squad.length} maybe={who.maybe.length} max={match.max_players} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
            <Text v="small" tone="dim" style={{ flex: 1 }}>{attendanceLine(who, match.max_players)}</Text>
            {who.squad.length > 0 && <AvatarStack members={who.squad.map((r) => member(r.member_id))} max={6} size={30} />}
          </View>
        </View>
      </Pressable>
      <View style={{ marginTop: 14, gap: 8 }}>
        <RsvpButtons matchId={match.id} value={who.mine?.response ?? null} />
        {who.mine?.waitlisted && <Text v="small" tone="dim">Sei in lista d&apos;attesa. Se si libera un posto entri da solo e ti avvisiamo.</Text>}
      </View>
    </Ticket>
  );
}
