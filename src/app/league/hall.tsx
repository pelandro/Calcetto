import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { partnershipsQuery, recordsQuery } from '@/data/queries';
import { awardList } from '@/domain/cards';
import { balanceLine, rivalRecords } from '@/domain/opponents';
import { bestPairs, recordsOf } from '@/domain/team';
import type { Match, RecordKind } from '@/domain/types';
import { fmtAvg, fmtFull, joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Avatar } from '@/ui/Avatar';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const RECORD: Record<RecordKind, { title: string; value: (v: number, m: Match | undefined) => string }> = {
  win: { title: 'Vittoria più larga', value: (v, m) => (m ? `${m.score_a}–${m.score_b}` : `+${v}`) },
  win_streak: { title: 'Vittorie di fila', value: String },
  goals: { title: 'Più gol in una partita', value: String },
  rating: { title: 'Pagella più alta', value: fmtAvg },
  played_streak: { title: 'Presenze di fila', value: String },
  goal_streak: { title: 'Partite a segno di fila', value: String },
};

/** La bacheca della squadra: i record di sempre, le coppie che vincono, le stagioni passate. */
export default function Hall() {
  const { league } = useCurrentLeague();
  const { name, member, matches, archive } = useLeagueData();
  const bests = useQuery(recordsQuery(league.id));
  const together = useQuery(partnershipsQuery(league.id, null));
  if (!bests.data || !together.data) return <Screen><Loading of={[bests, together]}><Skeleton height={360} /><Skeleton height={180} /></Loading></Screen>;
  const records = recordsOf(bests.data);
  const pairs = bestPairs(together.data, 3);
  const rivals = rivalRecords(matches);
  if (!records.length && !archive.length && !rivals.length) return <Screen refresh><Empty icon="medal" title="Ancora nessun record" body="Si comincia dalla prima partita con il risultato." /></Screen>;

  return (
    <Screen refresh>
      {records.length > 0 && (
        <Section title="Record">
          <Group>
            {records.map((r) => {
              const m = matches.find((x) => x.id === r.match);
              const when = m && fmtFull(m.starts_at);
              const { title, value } = RECORD[r.kind];
              return (
                <Row
                  key={r.kind}
                  testID={`record-${r.kind}`}
                  title={title}
                  subtitle={[r.who.length ? joinNames(r.who.map(name)) : r.kind === 'win' && m && `Contro ${m.team_b_name}`, r.who.length < 2 && when].filter(Boolean).join(', ')}
                  right={<Num size={32}>{value(r.value, m)}</Num>}
                  onPress={() => router.push(r.who.length === 1 && r.kind.endsWith('streak') ? `/player/${r.who[0]}` : `/match/${r.match}`)}
                />
              );
            })}
          </Group>
        </Section>
      )}
      {rivals.length > 0 && (
        <Section title="Le sfide">
          <Group>
            {rivals.map((r) => (
              <View key={r.name} testID={`rival-${r.name}`} accessible accessibilityLabel={`Contro ${r.name}: ${balanceLine(r)}, gol ${r.goalsFor} a ${r.goalsAgainst}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text v="strong" numberOfLines={1}>{r.name}</Text>
                  <Text v="small" tone="dim">{balanceLine(r)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Num size={27}>{r.goalsFor}–{r.goalsAgainst}</Num>
                  <Text v="tiny" tone="dim">gol</Text>
                </View>
              </View>
            ))}
          </Group>
        </Section>
      )}
      {pairs.length > 0 && (
        <Section title="Le coppie che vincono">
          <Group>
            {pairs.map((p) => (
              <Row
                key={p.a + p.b}
                left={<View style={{ flexDirection: 'row' }}><Avatar member={member(p.a)} size={40} /><View style={{ marginLeft: -12 }}><Avatar member={member(p.b)} size={40} /></View></View>}
                title={`${name(p.a)} e ${name(p.b)}`}
                titleLines={2}
                subtitle={`Su ${p.played} insieme`}
                right={<Num size={32}>{p.wins}</Num>}
                onPress={() => router.push({ pathname: '/compare', params: { a: p.a, b: p.b } })}
              />
            ))}
          </Group>
          <Text v="small" tone="dim">A destra le partite vinte dalla stessa parte.</Text>
        </Section>
      )}
      {archive.length > 0 && (
        <Section title="Albo d'oro">
          <Group>
            {archive.map(({ season, awards }) => {
              const best = awardList(awards).find((a) => a.kind === 'best_player');
              return <Row key={season.id} left={best && <Avatar member={member(best.who[0])} size={40} />} title={season.name} subtitle={best ? `${joinNames(best.who.map(name))}, miglior giocatore` : 'Senza premi'} onPress={() => router.push(`/season/${season.id}`)} />;
            })}
          </Group>
        </Section>
      )}
    </Screen>
  );
}
