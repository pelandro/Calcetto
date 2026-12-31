import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { isExpiredPoll, isOver, isPolling, type Attendance } from '@/data/hooks';
import { needed } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { fmtShort, fmtTime, fmtWeekday, joinNames, timeLeft } from '@/lib/format';
import { useNow } from '@/lib/now';
import { font, useTheme } from '@/theme';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';
import { AnswerPill } from './AnswerPill';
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
  const played = match.status === 'closed' || match.status === 'voting';
  const polling = isPolling(match);
  const unrecorded = match.status === 'scheduled' && isOver(match, now);
  const expired = isExpiredPoll(match, now);
  const open = match.status === 'scheduled' && !unrecorded && who;
  return (
    <Pressable
      testID={`match-${match.status}`}
      accessibilityRole="button"
      onPress={() => router.push(`/match/${match.id}`)}
      android_ripple={{ color: c.chalk }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
      <View style={{ width: 44, alignItems: 'center' }}>
        <Num bold size={36} color={off || polling ? c.faint : c.text}>{polling ? '?' : d.getDate()}</Num>
        <Text v="tiny" tone="dim" maxFontSizeMultiplier={1.1}>{polling ? 'data' : month.format(d).replace('.', '')}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        {played ? (
          <Score match={match} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text v="strong" tone={off ? 'dim' : 'text'} numberOfLines={2} style={[{ flex: 1 }, off && { textDecorationLine: 'line-through' }]}>
              {polling ? 'Data da decidere' : `${fmtWeekday(match.starts_at)} alle ${fmtTime(match.starts_at)}`}
            </Text>
            {open && !polling && <AnswerPill mine={who.mine} />}
          </View>
        )}
        {open && !polling ? (
          <>
            <Slots going={who.squad.length} maybe={who.maybe.length} max={needed(match)} />
            <Text v="small" tone="dim" numberOfLines={2}>{attendanceLine(who, match)}. {match.venue}</Text>
          </>
        ) : (
          <Text v="small" tone={match.status === 'voting' ? 'accentInk' : unrecorded || expired ? 'warm' : 'dim'} numberOfLines={polling ? 2 : 1} style={match.status === 'voting' && { fontFamily: font.semibold }}>
            {off
              ? `Annullata${match.cancel_reason ? `: ${match.cancel_reason}` : ''}`
              : match.status === 'voting'
                ? `Si vota ancora per ${timeLeft(match.voting_closes_at!, now)}`
                : expired
                  ? `Sondaggio scaduto: va scelta la data. ${match.venue}`
                  : polling
                  ? `Si sceglie fra ${joinNames(match.date_options!.map(fmtShort))}. ${match.venue}`
                  : unrecorded
                    ? `Manca il risultato. ${match.venue}`
                    : match.venue}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 13, minHeight: 76 } });
