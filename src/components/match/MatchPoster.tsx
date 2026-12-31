import { Text, View } from 'react-native';
import type { MatchDetail } from '@/data/queries';
import { placesOf, type Lineup } from '@/domain/lineup';
import { scorersOf } from '@/domain/messages';
import { joinNames, fmtVote } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { font } from '@/theme';
import { Icon, type IconName } from '@/ui/icons';
import { CLUB_TONES } from '../club/ClubBackdrop';
import { Pitch, pitchHeight } from './Pitch';
import { ShirtScore } from './Score';

export const POSTER_H = 640;
const { ink, loud } = CLUB_TONES.black;

/** La locandina a fine partita: risultato, chi ha segnato, l'MVP quando c'e', e chi era in campo. */
export function MatchPoster({ d, lineup, story = [] }: { d: MatchDetail; lineup: Lineup; story?: string[] }) {
  const { name } = useLeagueData();
  const both = d.match.internal;
  const scorers = (['A', 'B'] as const).flatMap((team) => {
    if (team === 'B' && !both) return [];
    const list = scorersOf(d.goals, team, name);
    const label = team === 'A' ? d.match.team_a_name : d.match.team_b_name;
    return list ? [{ icon: 'ball' as const, text: both ? `${label}: ${list}` : list }] : [];
  });
  const mvps = d.ratings.filter((r) => r.is_mvp && r.rating !== null);
  const facts = [
    ...scorers,
    mvps.length > 0 && { icon: 'crown' as const, text: `${joinNames(mvps.map((r) => name(r.member_id)))}, MVP con ${fmtVote(mvps[0].rating!)}` },
    // due righe del racconto: di piu' il campo non ci starebbe
    ...story.slice(0, 2).map((text) => ({ icon: 'flame' as const, text })),
  ].filter((f) => !!f);
  // il campo prende cio' che resta: piu' linee ha il modulo, piu' si stringe
  const room = facts.length ? 296 - Math.max(0, facts.length - 2) * 24 : 340;
  const full = pitchHeight(placesOf(lineup.formation), 300);
  return (
    <View style={{ alignItems: 'center', gap: 16 }}>
      <ShirtScore match={d.match} width={132} />
      {facts.length > 0 && <View style={{ width: 300, gap: 6 }}>{facts.map((f) => <Fact key={f.text} {...f} />)}</View>}
      {both ? (
        // due campi affiancati avrebbero nomi illeggibili: due elenchi
        <View style={{ flexDirection: 'row', width: 300, gap: 16 }}>
          {(['A', 'B'] as const).map((team) => (
            <View key={team} style={{ flex: 1, gap: 3 }}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14, color: loud }}>{team === 'A' ? d.match.team_a_name : d.match.team_b_name}</Text>
              {d.roster.filter((r) => r.played && r.team === team).map((r) => (
                <Text key={r.member_id} allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: ink }}>{name(r.member_id)}</Text>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ width: 300 * Math.min(1, room / full) }}><Pitch lineup={lineup} /></View>
      )}
    </View>
  );
}

const Fact = ({ icon, text }: { icon: IconName; text: string }) => (
  <View style={{ flexDirection: 'row', gap: 9, justifyContent: 'center' }}>
    <View style={{ paddingTop: 1 }}><Icon name={icon} size={18} color={loud} /></View>
    <Text allowFontScaling={false} numberOfLines={2} style={{ fontFamily: font.semibold, fontSize: 14.5, lineHeight: 20, color: ink, flexShrink: 1 }}>{text}</Text>
  </View>
);
