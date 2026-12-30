import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { awardsQuery, statsQuery } from '@/data/queries';
import { AWARD_NAME, awardList } from '@/domain/cards';
import { rank, RANKINGS } from '@/domain/rankings';
import { joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

export default function SeasonScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { seasons, name, member, playerOf } = useLeagueData();
  const season = seasons.find((s) => s.id === id);
  const live = season?.status === 'active';
  const awardsOf = useQuery(awardsQuery(league.id, id));
  const statsOf = useQuery(statsQuery(league.id, id));
  const awards = awardsOf.data;
  const stats = statsOf.data;
  const byKind = awardList(awards ?? []);
  const best = byKind.find((k) => k.kind === 'best_player');
  const winner = best && member(best.who[0]);

  return (
    <Screen refresh loading={!awards || !stats}>
      <Stack.Screen options={{ title: season ? `Stagione ${season.name}` : 'Stagione' }} />
      {!awards || !stats ? (
        <Loading of={[awardsOf, statsOf]}><Skeleton height={300} /></Loading>
      ) : !stats.length ? (
        <Empty icon="trophy" title="Nessuna partita in questa stagione" body="Non c'è niente da premiare." />
      ) : (
        <>
          {winner && best && (
            <Pressable accessibilityRole="button" onPress={() => router.push(`/player/${winner.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
              <PlayerCard compact player={playerOf(winner)} stats={stats.find((x) => x.member_id === winner.id)} card={{ kind: 'stagione', reason: '' }} width={140} />
              <View style={{ flex: 1 }}>
                <Text v="title">{joinNames(best.who.map(name))}</Text>
                <Text>{live ? 'Per ora il miglior giocatore' : 'Miglior giocatore'}</Text>
                <Text tone="dim">{best.value}</Text>
              </View>
            </Pressable>
          )}
          {!live && <Button testID="recap" icon="play" title="Rivedi la stagione" onPress={() => router.push(`/season/${id}/recap`)} />}
          <Section title={live ? 'Premi, se finisse oggi' : 'Premi'}>
            {byKind.length ? <Group>{byKind.map((a) => <AwardRow key={a.kind} {...a} />)}</Group> : <Text tone="dim">Troppe poche partite per assegnare dei premi.</Text>}
          </Section>
          {(['avg', 'goals', 'assists'] as const).map((key) => {
            const def = RANKINGS.find((r) => r.key === key)!;
            const rows = rank(stats, def, league.ranking_min_matches).filter((r) => r.position !== null).slice(0, 5);
            return rows.length ? (
              <Section key={key} title={def.label}>
                <Group>
                  {rows.map((r) => <Row key={r.stats.member_id} left={<><Num size={21} center color={c.faint} style={{ width: 20 }}>{r.position}</Num><Avatar member={member(r.stats.member_id)} size={36} /></>} title={name(r.stats.member_id)} subtitle={def.detail(r.stats)} right={<Num size={29}>{def.format(r.value)}</Num>} onPress={() => router.push(`/player/${r.stats.member_id}`)} />)}
                </Group>
              </Section>
            ) : null;
          })}
        </>
      )}
    </Screen>
  );
}

function AwardRow({ kind, who, value }: ReturnType<typeof awardList>[number]) {
  const { member, name } = useLeagueData();
  // sui telefoni stretti il valore a destra schiaccerebbe il nome: va sotto, col premio
  const narrow = useWindowDimensions().width < 360;
  return (
    <Row
      left={<Avatar member={member(who[0])} size={40} />}
      title={joinNames(who.map(name))}
      titleLines={3}
      subtitle={narrow ? `${AWARD_NAME[kind]}. ${value}` : AWARD_NAME[kind]}
      value={narrow ? undefined : value}
      chevron={false}
      onPress={() => router.push(`/player/${who[0]}`)}
    />
  );
}
