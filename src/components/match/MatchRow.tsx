import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Attendance } from '@/data/hooks';
import type { Match } from '@/domain/types';
import { fmtTime, fmtWeekday, timeLeft } from '@/lib/format';
import { useNow } from '@/lib/now';
import { font, useTheme } from '@/theme';
import { Text } from '@/ui/Text';
import { attendanceLine } from './attendance';
import { Score } from './Score';
import { Slots } from './Slots';

const month = new Intl.DateTimeFormat('it-IT', { month: 'short' });

/** Una partita in elenco: data a sinistra come su un calendario da muro, a destra quel che conta adesso. */
export function MatchRow({ match, who }: { match: Match; who?: Attendance }) {
  const { c } = useTheme();
  const d = new Date(match.starts_at);
  const now = useNow();
  const off = match.status === 'cancelled';
  return (
    <Pressable
      testID={`match-${match.status}`}
      accessibilityRole="button"
      onPress={() => router.push(`/match/${match.id}`)}
      android_ripple={{ color: c.chalk }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
      <View style={[{ width: 44, alignItems: 'center' }, off && { opacity: 0.5 }]}>
        <Text v="title" maxFontSizeMultiplier={1.1} style={{ fontSize: 28, lineHeight: 32 }}>{d.getDate()}</Text>
        <Text v="tiny" tone="dim" maxFontSizeMultiplier={1.1}>{month.format(d).replace('.', '')}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        {match.status === 'closed' || match.status === 'voting' ? (
          <Score match={match} />
        ) : (
          <Text v="strong" numberOfLines={1} style={off ? { textDecorationLine: 'line-through' } : undefined}>{fmtWeekday(match.starts_at)} alle {fmtTime(match.starts_at)}</Text>
        )}
        {match.status === 'scheduled' && who ? (
          <>
            <Slots going={who.squad.length} maybe={who.maybe.length} max={match.max_players} />
            <Text v="small" tone="dim" numberOfLines={1}>{match.venue}. {attendanceLine(who, match.max_players, true)}</Text>
          </>
        ) : (
          <Text v="small" tone={match.status === 'voting' ? 'accentInk' : 'dim'} numberOfLines={1} style={match.status === 'voting' && { fontFamily: font.semibold }}>
            {off ? `Annullata${match.cancel_reason ? `: ${match.cancel_reason}` : ''}` : match.status === 'voting' ? `Pagelle aperte ancora per ${timeLeft(match.voting_closes_at!, now)}` : match.venue}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 13, minHeight: 76 } });
