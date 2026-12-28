import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { awardsQuery, statsQuery } from '@/data/queries';
import { AWARD_NAME, AWARD_ORDER } from '@/domain/cards';
import { rank, RANKINGS } from '@/domain/rankings';
import type { Award, AwardKind } from '@/domain/types';
import { count, fmtAvg, joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { font } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const AWARD_VALUE: Record<AwardKind, (v: number) => string> = {
  best_player: (v) => `Media ${fmtAvg(v)}`,
  top_scorer: (v) => `${v} gol`,
  top_assist: (v) => `${v} assist`,
  most_mvp: (v) => (v === 1 ? '1 volta' : `${v} volte`),
  most_present: (v) => count(v, 'partita', 'partite'),
  most_consistent: (v) => `Scarto medio ${fmtAvg(v)}`,
  best_keeper: (v) => `Media ${fmtAvg(v)} in porta`,
};

export default function SeasonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { seasons, name, member, career, playerOf } = useLeagueData();
  const season = seasons.find((s) => s.id === id);
  const live = season?.status === 'active';
  const awardsOf = useQuery(awardsQuery(league.id, id));
  const statsOf = useQuery(statsQuery(league.id, id));
  const awards = awardsOf.data;
  const stats = statsOf.data;
  const byKind = AWARD_ORDER.flatMap((kind) => {
    const list = (awards ?? []).filter((a) => a.kind === kind);
    return list.length ? [{ kind, list }] : [];
  });
  const best = byKind.find((k) => k.kind === 'best_player');
  const winner = best && member(best.list[0].member_id);

  return (
    <Screen refresh>
      <Stack.Screen options={{ title: season ? `Stagione ${season.name}` : 'Stagione' }} />
      {!awards || !stats ? (
        <Loading of={[awardsOf, statsOf]}><Skeleton height={300} /></Loading>
      ) : !stats.length ? (
        <Empty icon="trophy" title="Nessuna partita in questa stagione" body="Non c'è niente da premiare." />
      ) : (
        <>
          {winner && best && (
            <Pressable accessibilityRole="button" onPress={() => router.push(`/player/${winner.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
              <PlayerCard compact player={playerOf(winner)} stats={career.get(winner.id)} card={{ kind: 'stagione', reason: '' }} width={140} />
              <View style={{ flex: 1 }}>
                <Text v="title">{best.list.map((a) => name(a.member_id)).join(' e ')}</Text>
                <Text>{live ? 'Per ora il miglior giocatore' : 'Miglior giocatore'}</Text>
                <Text tone="dim">{AWARD_VALUE.best_player(Number(best.list[0].value))}</Text>
              </View>
            </Pressable>
          )}
          <Section title={live ? 'Premi, se finisse oggi' : 'Premi'}>
            {byKind.length ? <Group>{byKind.map(({ kind, list }) => <AwardRow key={kind} kind={kind} list={list} />)}</Group> : <Text tone="dim">Troppe poche partite per assegnare dei premi.</Text>}
          </Section>
          {(['avg', 'goals', 'assists'] as const).map((key) => {
            const def = RANKINGS.find((r) => r.key === key)!;
            const rows = rank(stats, def, league.ranking_min_matches).filter((r) => r.position !== null).slice(0, 5);
            return rows.length ? (
              <Section key={key} title={def.label}>
                <Group>
                  {rows.map((r) => <Row key={r.stats.member_id} left={<><Text v="label" tone="faint" center style={{ width: 20 }}>{r.position}</Text><Avatar member={member(r.stats.member_id)} size={36} /></>} title={name(r.stats.member_id)} subtitle={def.detail(r.stats)} right={<Text tabular style={{ fontFamily: font.display, fontSize: 23, lineHeight: 30, letterSpacing: -0.4 }}>{def.format(r.value)}</Text>} onPress={() => router.push(`/player/${r.stats.member_id}`)} />)}
                </Group>
              </Section>
            ) : null;
          })}
        </>
      )}
    </Screen>
  );
}

function AwardRow({ kind, list }: { kind: AwardKind; list: Award[] }) {
  const { member, name } = useLeagueData();
  return (
    <Row
      left={<Avatar member={member(list[0].member_id)} size={40} />}
      title={joinNames(list.map((a) => name(a.member_id)))}
      titleLines={3}
      subtitle={AWARD_NAME[kind]}
      value={AWARD_VALUE[kind](Number(list[0].value))}
      chevron={false}
      onPress={() => router.push(`/player/${list[0].member_id}`)}
    />
  );
}
