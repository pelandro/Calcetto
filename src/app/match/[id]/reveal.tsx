import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveCard } from '@/components/card/LiveCard';
import { PlayerCard } from '@/components/card/PlayerCard';
import { useShareImage } from '@/components/card/ShareCard';
import { useMatch } from '@/data/hooks';
import { PigFlag } from '@/components/player/PigFlag';
import { XpBar, XpLines } from '@/components/player/XpBar';
import { worstOf } from '@/domain/cards';
import { fmtXp, shownOverall, START_OVERALL } from '@/domain/xp';
import { count, fmtShort, fmtVote } from '@/lib/format';
import { success, tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { markSeen } from '@/state/seen';
import { useCurrentLeague } from '@/state/session';
import { useTheme, voteColor } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { Loading, Skeleton } from '@/ui/feedback';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

/** Il momento del terzo tempo: la carta si gira e l'Overall si muove davanti ai tuoi occhi. */
export default function Reveal() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, me } = useCurrentLeague();
  const { member, career, cardOf, playerOf, loading, essential } = useLeagueData();
  const query = useMatch(id);
  const { data } = query;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const mine = data?.ratings.find((r) => r.member_id === me.id);
  const opened = !!mine;
  useEffect(() => { if (opened) void markSeen(`reveal.${id}`); }, [opened, id]);
  const before = mine?.overall_before ?? START_OVERALL;
  const after = mine?.overall_after ?? before;
  const { value: shown, done: settled } = useCountUp(before, data ? after : undefined);
  const m = member(me.id);
  // la carta di oggi puo' essere gia' cambiata: qui si mostra quella con l'Overall di questa partita
  const cardWidth = Math.min(width * 0.68, (height - 420) * 0.72, 300);
  const card = m && { player: playerOf(m), stats: career.get(me.id), card: cardOf(me.id) };
  const image = useShareImage(card && <PlayerCard {...card} width={236} overall={after} />, { caption: `${league.name}, ${data ? fmtShort(data.match.starts_at) : ''}`, title: 'Condividi la carta' });

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const all = () => router.replace(`/match/${id}`);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconButton testID="close" icon="close" label="Chiudi" onPress={leave} />
        {mine && <IconButton icon="share" label="Condividi la carta" disabled={image.busy} onPress={image.share} />}
      </View>
      {!data || loading || !card ? (
        <View style={{ alignItems: 'center', paddingTop: 40, paddingHorizontal: 20 }}><Loading of={[query, ...essential]}><Skeleton width={260} height={370} /></Loading></View>
      ) : !mine ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 20 }}>
          <Text v="title">{data.match.status === 'closed' ? 'Questa volta non eri in campo' : 'Le pagelle non sono ancora uscite'}</Text>
          <Button title="Vai alla partita" onPress={all} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 24, paddingBottom: insets.bottom + 24, gap: 24, flexGrow: 1, justifyContent: 'center' }}>
          <LiveCard flip {...card} width={Math.max(180, cardWidth)} overall={shown} />
          {settled && (
            <Animated.View entering={FadeIn.duration(300)} style={{ gap: 18, width: '100%', maxWidth: 420 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <Fact label="La tua media" value={mine.rating === null ? 's.v.' : fmtVote(mine.rating)} color={mine.rating === null ? c.text : voteColor(mine.rating, c)} />
                <Fact label="Posizione" value={mine.rank ? `${mine.rank}°` : '–'} />
                <Fact label="Voti ricevuti" value={String(mine.votes_count)} />
              </View>
              {mine.is_mvp && <Text v="heading" center tone="good">MVP della partita</Text>}
              {league.porcobaleno !== false && worstOf(data.ratings).has(me.id) && (
                <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}><PigFlag size={20} /><Text v="heading">Porcobaleno della partita</Text></View>
              )}
              {mine.rating === null && <Text center>Troppi pochi voti: niente XP, l&apos;Overall resta com&apos;è. Servono almeno {count(league.min_ballots, 'scheda', 'schede')}.</Text>}
              {mine.rating !== null && mine.xp && (
                <View testID="xp" style={{ gap: 14 }}>
                  <Text v="heading" center tone={mine.xp.total < 0 ? 'warm' : 'good'}>{fmtXp(mine.xp.total)}</Text>
                  <XpBar overall={after} from={before} style={m?.card_style} />
                  <XpLines xp={mine.xp} rating={mine.rating} before={before} />
                </View>
              )}
              <Button testID="all-ratings" title="Vedi tutte le pagelle" onPress={all} />
            </Animated.View>
          )}
        </ScrollView>
      )}
      {image.frame}
    </View>
  );
}

function Fact({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View accessible style={{ alignItems: 'center' }}>
      <Num bold size={54} color={color}>{value}</Num>
      <Text v="small" tone="dim">{label}</Text>
    </View>
  );
}

/** Dal vecchio Overall al nuovo, un punto alla volta, dopo che la carta si e' girata. */
function useCountUp(from: number, to: number | undefined): { value: number; done: boolean } {
  const still = useReducedMotion();
  const start = shownOverall(from);
  const target = to === undefined ? null : shownOverall(to);
  const [state, setState] = useState<{ value: number; done: boolean } | null>(null);
  useEffect(() => {
    if (target === null) return;
    if (still || start === target) {
      const t = setTimeout(() => setState({ value: target, done: true }), still ? 0 : 1100);
      return () => clearTimeout(t);
    }
    let v = start;
    let timer = setTimeout(function step() {
      v += v < target ? 1 : -1;
      setState({ value: v, done: v === target });
      if (v !== target) {
        tick();
        timer = setTimeout(step, 260);
      } else if (target > start) success();
    }, 1300);
    return () => clearTimeout(timer);
  }, [start, target, still]);
  return state ?? { value: start, done: false };
}
