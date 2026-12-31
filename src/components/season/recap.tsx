import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { AWARD_NAME, type awardList } from '@/domain/cards';
import type { teamTotals } from '@/domain/story';
import type { TeamRecord } from '@/domain/types';
import { joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { Avatar } from '@/ui/Avatar';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';
import { CLUB_TONES, type ClubTone } from '../club/ClubBackdrop';

export type SeasonAward = ReturnType<typeof awardList>[number];
type Figure = [value: string | number, label: string];

/** Entra dopo `i` battute. Con le animazioni ridotte compare e basta. */
export const Step = ({ i, children }: { i: number; children: React.ReactNode }) => (
  <Animated.View entering={FadeInDown.delay(120 + i * 130).duration(420)}>{children}</Animated.View>
);

/** Il numero di cui parla la schermata. */
export const Big = ({ value, tone, size = 150 }: { value: string | number; tone: ClubTone; size?: number }) => (
  <Animated.View entering={ZoomIn.delay(80).duration(380)}><Num bold size={size} color={CLUB_TONES[tone].loud}>{value}</Num></Animated.View>
);

/** Numeri in fila, ognuno con la sua parola sotto. */
export function Figures({ list, tone, size = 46 }: { list: Figure[]; tone: ClubTone; size?: number }) {
  const { ink, dim } = CLUB_TONES[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      {list.map(([value, label]) => (
        <View key={label} accessible style={{ flex: 1 }}>
          <Num bold size={size} color={ink}>{value}</Num>
          <Text v="small" maxFontSizeMultiplier={1.15} style={{ color: dim }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** In tanti a pari merito: i primi due nomi e quanti altri. */
const shortNames = (n: string[]) => (n.length > 3 ? `${n[0]}, ${n[1]} e altri ${n.length - 2}` : joinNames(n));

type Totals = ReturnType<typeof teamTotals>;

/** Contro altri si contano vittorie e sconfitte; quando si e' giocato solo fra di noi, chi ha vinto di piu'. */
export const teamFigures = (t: TeamRecord, mine: Totals): Figure[][] => {
  if (t.wins + t.draws + t.losses > 0) return [[[t.wins, 'vinte'], [t.draws, 'pari'], [t.losses, 'perse']], [[t.goals_for, 'gol fatti'], [t.goals_against, 'gol subiti']]];
  // il server non sa sempre da che parte stavamo: con partite contro altri e nessun bilancio non si inventa niente
  return mine.played && !mine.outside ? [[[mine.winsA, 'ai Chiari'], [mine.draws, 'pari'], [mine.winsB, 'agli Scuri']], [[mine.goals, 'gol segnati']]] : [];
};

export function Awards({ list, tone, animated }: { list: SeasonAward[]; tone: ClubTone; animated?: boolean }) {
  const { member, name } = useLeagueData();
  const { ink, dim, loud } = CLUB_TONES[tone];
  return (
    <View style={{ gap: 12 }}>
      {list.map((a, i) => {
        const row = (
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar member={member(a.who[0])} size={42} />
            <View style={{ flex: 1 }}>
              <Text v="strong" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: ink }}>{shortNames(a.who.map(name))}</Text>
              <Text v="small" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: dim }}>{AWARD_NAME[a.kind]}</Text>
            </View>
            <Text v="smallStrong" maxFontSizeMultiplier={1.15} style={{ color: loud }}>{a.value}</Text>
          </View>
        );
        return animated ? <Step key={a.kind} i={i + 1}>{row}</Step> : <View key={a.kind}>{row}</View>;
      })}
    </View>
  );
}

/** La stagione in un'immagine sola, da mandare nel gruppo. */
export function SeasonPoster({ name, team, totals, awards }: { name: string; team: TeamRecord; totals: Totals; awards: SeasonAward[] }) {
  const { ink, loud } = CLUB_TONES.black;
  const [results] = teamFigures(team, totals);
  return (
    <View style={{ width: 312, gap: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14 }}>
        <Num bold size={96} color={loud}>{team.played}</Num>
        <View style={{ flex: 1, paddingBottom: 6 }}>
          <Text allowFontScaling={false} v="heading" style={{ color: ink }}>{team.played === 1 ? 'partita' : 'partite'} nella stagione {name}</Text>
        </View>
      </View>
      {results && <Figures list={results} tone="black" size={38} />}
      <Awards list={awards.slice(0, 5)} tone="black" />
    </View>
  );
}
