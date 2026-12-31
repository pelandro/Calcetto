import { useQuery } from '@tanstack/react-query';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShareImage } from '@/components/card/ShareCard';
import { CLUB_TONES, ClubBackdrop, type ClubTone } from '@/components/club/ClubBackdrop';
import { Crest } from '@/components/club/Crest';
import { ShirtScore } from '@/components/match/Score';
import { Awards, Big, Figures, SeasonPoster, Step, teamFigures } from '@/components/season/recap';
import { awardsQuery, historyQuery, partnershipsQuery, teamRecordQuery } from '@/data/queries';
import { awardList } from '@/domain/cards';
import { teamTotals } from '@/domain/story';
import { bestPairs, seasonOf } from '@/domain/team';
import { count, fmtDay, fmtVote } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button, IconButton } from '@/ui/Button';
import { Loading, Skeleton } from '@/ui/feedback';
import { Text } from '@/ui/Text';

interface Slide { key: string; tone: ClubTone; body: ReactNode }

/** La stagione appena finita, una schermata alla volta. Si va avanti toccando, senza fretta. */
export default function Recap() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, me } = useCurrentLeague();
  const { seasons, matches, member, name, essential, loading } = useLeagueData();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [at, setAt] = useState(0);

  // dalla notifica arriva «last»: l'ultima messa in archivio
  const season = id === 'last' ? seasons.find((s) => s.status === 'archived') : seasons.find((s) => s.id === id);
  const on = { enabled: !!season };
  const sid = season?.id ?? '';
  const team = useQuery({ ...teamRecordQuery(league.id, sid), ...on });
  const awardsOf = useQuery({ ...awardsQuery(league.id, sid), ...on });
  const pairsOf = useQuery({ ...partnershipsQuery(league.id, sid), ...on });
  const historyOf = useQuery({ ...historyQuery(league.id, me.id), ...on });

  const awards = awardList(awardsOf.data ?? []);
  const totals = teamTotals(matches.filter((m) => m.season_id === sid && (m.status === 'closed' || m.status === 'voting')));
  const image = useShareImage(season && team.data && <SeasonPoster name={season.name} team={team.data} totals={totals} awards={awards} />, { caption: league.name, title: 'Condividi la stagione', height: 600 });
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const ready = !loading && !!team.data && !!awardsOf.data && !!pairsOf.data && !!historyOf.data;
  if (!season || !ready || !team.data!.played) {
    const empty = !loading && (!season || (ready && !team.data!.played));
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 6, paddingHorizontal: 12 }}>
        <IconButton testID="close" icon="close" label="Chiudi" onPress={leave} />
        <View style={{ padding: 20, gap: 16 }}>
          {empty ? <Text v="title">In questa stagione non si è giocato</Text> : <Loading of={[...essential, team, awardsOf, pairsOf, historyOf]}><Skeleton height={420} /></Loading>}
        </View>
      </View>
    );
  }

  const slides = build();
  const i = Math.min(at, slides.length - 1);
  const { tone, key, body } = slides[i];
  const { ink, dim } = CLUB_TONES[tone];
  const last = i === slides.length - 1;
  const go = (to: number) => {
    tick();
    setAt(to);
  };

  // si sfoglia anche col dito, da una parte e dall'altra
  const swipe = Gesture.Pan().runOnJS(true).activeOffsetX([-24, 24]).failOffsetY([-30, 30]).onEnd((e) => {
    if (e.translationX < -40 && !last) go(i + 1);
    else if (e.translationX > 40 && i > 0) go(i - 1);
  });

  return (
    <GestureDetector gesture={swipe}>
    <View style={{ flex: 1 }}>
      {/* solo finche' e' davanti: altrimenti l'ora resta bianca anche sulla schermata che si apre sopra */}
      {focused && <StatusBar style={tone === 'white' ? 'dark' : 'light'} />}
      <ClubBackdrop tone={tone} width={width} height={height} />
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View accessible accessibilityLabel={`Schermata ${i + 1} di ${slides.length}`} style={{ flexDirection: 'row', gap: 5 }}>
          {slides.map((s, n) => <View key={s.key} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: ink, opacity: n <= i ? 1 : 0.28 }} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: -8 }}>
          <Crest height={38} />
          <Text v="smallStrong" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: dim, flex: 1 }}>Stagione {season.name}</Text>
          <IconButton testID="close" icon="close" label="Chiudi" color={ink} onPress={leave} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        {/* le due zone da toccare stanno sotto al contenuto, che non ha niente da premere */}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          <Pressable testID="recap-back" accessibilityRole="button" accessibilityLabel="Indietro" disabled={i === 0} onPress={() => go(i - 1)} style={{ flex: 1 }} />
          <Pressable testID="recap-next" accessibilityRole="button" accessibilityLabel="Avanti" disabled={last} onPress={() => go(i + 1)} style={{ flex: 2 }} />
        </View>
        <Animated.View key={key} entering={FadeIn.duration(220)} testID={`slide-${key}`} style={styles.body}>{body}</Animated.View>
      </View>
      <View style={{ paddingHorizontal: 28, paddingBottom: insets.bottom + 20, minHeight: 72 + insets.bottom, justifyContent: 'flex-end' }}>
        {last
          ? <Button testID="share-season" icon="share" title="Condividi la stagione" busy={image.busy} onPress={image.share} />
          : i === 0 && <Text v="small" maxFontSizeMultiplier={1.15} style={{ color: dim }}>Tocca per andare avanti</Text>}
      </View>
      {image.frame}
    </View>
    </GestureDetector>
  );

  function build(): Slide[] {
    const small = height < 700;
    const big = small ? 116 : 156;
    const title = (t: ClubTone, text: string) => <Text v="title" maxFontSizeMultiplier={1.15} style={{ color: CLUB_TONES[t].ink }}>{text}</Text>;
    const say = (t: ClubTone, text: string) => <Text maxFontSizeMultiplier={1.2} style={{ color: CLUB_TONES[t].dim }}>{text}</Text>;
    const mine = seasonOf(historyOf.data!, season!.id);
    const best = mine.best && matches.find((m) => m.id === mine.best!.match_id);
    const [pair] = bestPairs(pairsOf.data!, 1);
    return [
      {
        key: 'team', tone: 'black',
        body: <>
          <View style={{ gap: 8 }}><Big value={team.data!.played} tone="black" size={big} />{title('black', team.data!.played === 1 ? 'partita insieme' : 'partite insieme')}</View>
          {teamFigures(team.data!, totals).map((list, n) => <Step key={n} i={n + 1}><Figures list={list} tone="black" /></Step>)}
        </>,
      },
      ...(mine.played ? [{
        key: 'you', tone: 'maroon' as const,
        body: <>
          <View style={{ gap: 8 }}><Big value={mine.average === null ? mine.played : fmtVote(mine.average)} tone="maroon" size={big} />{title('maroon', mine.average === null ? 'le tue presenze' : 'la tua media voto')}</View>
          <Step i={1}><Figures tone="maroon" list={[[mine.played, mine.played === 1 ? 'presenza' : 'presenze'], [mine.goals, 'gol'], [mine.assists, 'assist']]} /></Step>
          {mine.mvps > 0 && <Step i={2}>{say('maroon', `MVP della partita ${count(mine.mvps, 'volta', 'volte')}.`)}</Step>}
        </>,
      }] : []),
      ...(best && mine.best ? [{
        key: 'best', tone: 'white' as const,
        body: <>
          <View style={{ gap: 8 }}><Big value={fmtVote(mine.best.rating!)} tone="white" size={big} />{title('white', 'la tua partita migliore')}</View>
          <Step i={1}>{say('white', [fmtDay(best.starts_at), mine.best.goals && `${mine.best.goals} gol`, mine.best.assists && `${mine.best.assists} assist`].filter(Boolean).join(', '))}</Step>
          <Step i={2}><View style={{ alignItems: 'flex-start' }}><ShirtScore match={best} width={small ? 92 : 120} /></View></Step>
        </>,
      }] : []),
      ...(pair ? [{
        key: 'pair', tone: 'maroon' as const,
        body: <>
          <Step i={0}><View style={{ flexDirection: 'row' }}><Avatar member={member(pair.a)} size={96} /><View style={{ marginLeft: -22 }}><Avatar member={member(pair.b)} size={96} /></View></View></Step>
          <Step i={1}><View style={{ gap: 6 }}>{title('maroon', `${name(pair.a)} e ${name(pair.b)}`)}{say('maroon', 'la coppia della stagione')}</View></Step>
          <Step i={2}><Figures tone="maroon" list={[[pair.wins, 'vinte insieme'], [pair.played, 'giocate insieme']]} /></Step>
        </>,
      }] : []),
      {
        key: 'awards', tone: 'black',
        body: <>
          <Step i={0}>{title('black', awards.length ? 'I premi' : 'Alla prossima')}</Step>
          {awards.length ? <Awards animated tone="black" list={awards.slice(0, small ? 5 : 7)} /> : <Step i={1}>{say('black', 'Troppe poche partite per assegnare dei premi.')}</Step>}
        </>,
      },
    ];
  }
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, gap: 12 },
  body: { flex: 1, justifyContent: 'center', gap: 28, paddingHorizontal: 28, maxWidth: 560, width: '100%', alignSelf: 'center', pointerEvents: 'none' },
});
