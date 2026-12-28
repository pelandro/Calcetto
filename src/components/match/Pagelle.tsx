import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Match, Rating, RosterEntry } from '@/domain/types';
import { count, fmtAvg, fmtFixed, fmtSigned } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { font, useTheme, voteColor } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/icons';
import { Group } from '@/ui/List';
import { Text } from '@/ui/Text';
import { You } from '@/ui/You';
import { TeamDot } from './Score';

/** Pagelle in ordine di media. Solo medie e numero di voti: chi ha dato cosa non lo sa nemmeno l'app. */
export function Pagelle({ match, ratings, roster }: { match: Match; ratings: Rating[]; roster: RosterEntry[] }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const { me } = useCurrentLeague();
  const narrow = useWindowDimensions().width < 360;
  const sideOf = new Map(roster.map((r) => [r.member_id, r.team]));
  const rows = [...ratings].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || name(a.member_id).localeCompare(name(b.member_id), 'it'));
  if (rows.every((r) => r.rating === null)) {
    return <Text tone="dim">Hanno votato in troppo pochi per pubblicare delle medie anonime. La partita conta per presenze, gol e assist, non per l&apos;Overall.</Text>;
  }
  return (
    <Group>
      {rows.map((r) => {
        const side = sideOf.get(r.member_id);
        const delta = r.overall_after !== null && r.overall_before !== null ? r.overall_after - r.overall_before : null;
        const moved = delta !== null && Math.abs(delta) >= 0.05;
        return (
          <Pressable
            key={r.member_id}
            testID={`pagella-${name(r.member_id)}`}
            accessibilityRole="button"
            accessibilityLabel={`${r.rank ? `${r.rank}°, ` : ''}${name(r.member_id)}, ${r.rating !== null ? `media ${fmtAvg(r.rating)} su ${count(r.votes_count, 'voto', 'voti')}` : 'senza voto'}${r.is_mvp ? ', MVP' : ''}`}
            onPress={() => router.push(`/player/${r.member_id}`)}
            android_ripple={{ color: c.chalk }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
            <Text v="label" tabular tone="faint" center style={{ width: 24 }}>{r.rank ?? '–'}</Text>
            <Avatar member={member(r.member_id)} size={narrow ? 34 : 42} ring={r.is_mvp ? c.accent : undefined} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {side && <TeamDot side={side} size={11} />}
                <Text v="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{name(r.member_id)}</Text>
                {r.member_id === me.id && <You />}
                {r.is_mvp && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="crown" size={14} color={c.good} />{!narrow && <Text v="smallStrong" tone="good">MVP</Text>}</View>}
              </View>
              <Text v="small" tone="dim" numberOfLines={1}>
                {[(!narrow || !moved) && count(r.votes_count, 'voto', 'voti'), moved && `Overall ${fmtSigned(delta)}`].filter(Boolean).join(', ')}
              </Text>
            </View>
            {r.rating !== null ? (
              <Text tabular style={{ fontFamily: font.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: voteColor(r.rating, c) }}>{r.rating === 10 ? '10' : fmtFixed(r.rating)}</Text>
            ) : (
              <Text v="small" tone="dim">s.v.</Text>
            )}
          </Pressable>
        );
      })}
    </Group>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 18, paddingVertical: 10, minHeight: 64 } });
