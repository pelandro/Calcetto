import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PigFlag } from '@/components/player/PigFlag';
import { worstOf } from '@/domain/cards';
import type { Match, Rating, RosterEntry } from '@/domain/types';
import { count, fmtVote } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme, voteColor } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/icons';
import { Group } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';
import { You } from '@/ui/You';
import { TeamDot } from './Score';

/** Pagelle in ordine di media. Solo medie e numero di voti: chi ha dato cosa sta in una schermata a parte, per chi puo' saperlo. */
export function Pagelle({ match, ratings, roster }: { match: Match; ratings: Rating[]; roster: RosterEntry[] }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const { me, league } = useCurrentLeague();
  const narrow = useWindowDimensions().width < 360;
  const sideOf = new Map(roster.map((r) => [r.member_id, r.team]));
  // il pallino serve a distinguere le squadre: contro gli avversari siamo tutti dalla stessa parte
  const bothSides = new Set(ratings.map((r) => sideOf.get(r.member_id))).size > 1;
  // la lega puo' spegnere il Porcobaleno: il voto piu' basso non si segnala
  const worst = league.porcobaleno === false ? new Set<string>() : worstOf(ratings);
  const rows = [...ratings].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || name(a.member_id).localeCompare(name(b.member_id), 'it'));
  if (rows.every((r) => r.rating === null)) {
    const none = rows.every((r) => !r.votes_count);
    return <Text tone="dim">{none ? 'Stavolta nessuno ha fatto le pagelle.' : 'Hanno votato in troppo pochi per pubblicare delle medie.'} La partita conta per presenze, gol e assist, non per l&apos;Overall.</Text>;
  }
  return (
    <Group>
      {rows.map((r) => {
        const side = bothSides ? sideOf.get(r.member_id) : undefined;
        const low = worst.has(r.member_id);
        return (
          <Pressable
            key={r.member_id}
            testID={`pagella-${name(r.member_id)}`}
            accessibilityRole="button"
            accessibilityLabel={`${r.rank ? `${r.rank}°, ` : ''}${name(r.member_id)}, ${r.rating !== null ? `media ${fmtVote(r.rating)} su ${count(r.votes_count, 'voto', 'voti')}` : 'senza voto'}${r.is_mvp ? ', MVP' : low ? ', Porcobaleno della partita' : ''}`}
            onPress={() => router.push(`/player/${r.member_id}`)}
            android_ripple={{ color: c.chalk }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
            <Num size={21} center color={c.faint} style={{ width: 24 }}>{r.rank ?? '–'}</Num>
            <Avatar member={member(r.member_id)} size={narrow ? 34 : 42} ring={r.is_mvp ? c.highlight : undefined} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {side && <TeamDot side={side} size={11} />}
                <Text v="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{name(r.member_id)}</Text>
                {r.member_id === me.id && <You />}
                {r.is_mvp && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="crown" size={14} color={c.accentInk} />{!narrow && <Text v="smallStrong" tone="accentInk">MVP</Text>}</View>}
                {low && <PigFlag />}
              </View>
              <Text v="small" tone="dim" numberOfLines={1}>{count(r.votes_count, 'voto', 'voti')}</Text>
            </View>
            {r.rating !== null ? (
              <Num size={30} color={voteColor(r.rating, c)}>{fmtVote(r.rating)}</Num>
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
