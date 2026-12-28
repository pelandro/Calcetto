import { Text, View } from 'react-native';
import type { MatchDetail } from '@/data/queries';
import { placesOf, type Lineup } from '@/domain/lineup';
import { scorersOf } from '@/domain/messages';
import { fmtAvg, joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { font } from '@/theme';
import { Icon, type IconName } from '@/ui/icons';
import { CLUB_TONES } from '../club/ClubBackdrop';
import { Pitch, pitchHeight } from './Pitch';
import { ShirtScore } from './Score';

export const POSTER_H = 640;
const { ink, loud } = CLUB_TONES.black;

/** La locandina a fine partita: risultato, chi ha segnato, l'MVP quando c'e', e chi era in campo. */
export function MatchPoster({ d, lineup }: { d: MatchDetail; lineup: Lineup }) {
  const { name } = useLeagueData();
  const scorers = scorersOf(d.goals, 'A', name);
  const mvps = d.ratings.filter((r) => r.is_mvp && r.rating !== null);
  const facts = [
    scorers && { icon: 'ball' as const, text: scorers },
    mvps.length > 0 && { icon: 'star' as const, text: `${joinNames(mvps.map((r) => name(r.member_id)))}, MVP con ${fmtAvg(mvps[0].rating!)}` },
  ].filter((f) => !!f);
  // il campo prende cio' che resta: piu' linee ha il modulo, piu' si stringe
  const room = facts.length ? 296 : 340;
  const full = pitchHeight(placesOf(lineup.formation), 300);
  return (
    <View style={{ alignItems: 'center', gap: 16 }}>
      <ShirtScore match={d.match} width={132} />
      {facts.length > 0 && <View style={{ width: 300, gap: 6 }}>{facts.map((f) => <Fact key={f.icon} {...f} />)}</View>}
      <View style={{ width: 300 * Math.min(1, room / full) }}><Pitch lineup={lineup} /></View>
    </View>
  );
}

const Fact = ({ icon, text }: { icon: IconName; text: string }) => (
  <View style={{ flexDirection: 'row', gap: 9, justifyContent: 'center' }}>
    <View style={{ paddingTop: 1 }}><Icon name={icon} size={18} color={loud} /></View>
    <Text allowFontScaling={false} numberOfLines={2} style={{ fontFamily: font.semibold, fontSize: 14.5, lineHeight: 20, color: ink, flexShrink: 1 }}>{text}</Text>
  </View>
);
