import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { partnershipsQuery, recordsQuery } from '@/data/queries';
import { AWARD_NAME, awardList } from '@/domain/cards';
import { balanceLine, rivalRecords } from '@/domain/opponents';
import { teamTotals } from '@/domain/story';
import { bestPairs, recordsOf } from '@/domain/team';
import type { Match, RecordKind } from '@/domain/types';
import { fmtAvg, fmtFull, joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { PlayerCard } from '@/components/card/PlayerCard';
import { CLUB_TONES } from '@/components/club/ClubBackdrop';
import { ClubBanner } from '@/components/club/ClubBanner';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { IconBadge } from '@/ui/IconBadge';
import type { IconName } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const RECORD_ICON: Record<RecordKind, IconName> = { win: 'trophy', win_streak: 'flame', goals: 'ball', rating: 'star', played_streak: 'users', goal_streak: 'flame' };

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
  const { c } = useTheme();
  const { name, member, matches, archive, playerOf, cardOf, career } = useLeagueData();
  const bests = useQuery(recordsQuery(league.id));
  const together = useQuery(partnershipsQuery(league.id, null));
  if (!bests.data || !together.data) return <Screen loading><Loading of={[bests, together]}><Skeleton height={360} /><Skeleton height={180} /></Loading></Screen>;
  const records = recordsOf(bests.data);
  const pairs = bestPairs(together.data, 3);
  const rivals = rivalRecords(matches);
  if (!records.length && !archive.length && !rivals.length) return <Screen refresh><Empty icon="medal" title="Ancora nessun record" body="Si comincia dalla prima partita con il risultato." /></Screen>;

  const played = matches.filter((m) => m.status !== 'cancelled' && m.score_a !== null);
  const sums = teamTotals(played);
  const goalsIn = (m: Match) => m.score_a! + (m.score_b ?? 0);
  // a pari gol resta la piu' recente
  const richest = sums.outside ? undefined : [...played].sort((a, b) => goalsIn(b) - goalsIn(a) || b.starts_at.localeCompare(a.starts_at))[0];
  // giocando solo fra di noi "vittorie" non dice niente: si dice chi ha vinto di piu'
  const totals = [
    { label: 'Partite', value: sums.played },
    ...(sums.outside ? [{ label: 'Vittorie', value: sums.wins }] : [{ label: 'Ai Chiari', value: sums.winsA }, { label: 'Agli Scuri', value: sums.winsB }]),
    { label: sums.outside ? 'Gol fatti' : 'Gol', value: sums.goals },
  ];

  return (
    <Screen refresh>
      <ClubBanner tone="maroon">
        <Text v="heading" style={{ color: CLUB_TONES.maroon.ink }}>{league.name}</Text>
        <View style={{ flexDirection: 'row', gap: 26 }}>
          {totals.map((t) => (
            <View key={t.label} accessible accessibilityLabel={`${t.label}: ${t.value}`}>
              <Num bold size={44} color={CLUB_TONES.maroon.loud}>{t.value}</Num>
              <Text v="small" style={{ color: CLUB_TONES.maroon.dim }}>{t.label}</Text>
            </View>
          ))}
        </View>
      </ClubBanner>
      {records.length > 0 && (
        <Section title="Record">
          <Group>
            {richest && <Row testID="record-richest" left={<IconBadge name="ball" ink={c.accentInk} />} title="La partita con più gol" subtitle={`${richest.score_a}–${richest.score_b}, ${fmtFull(richest.starts_at)}`} right={<Num size={32}>{goalsIn(richest)}</Num>} onPress={() => router.push(`/match/${richest.id}`)} />}
            {records.map((r) => {
              const m = matches.find((x) => x.id === r.match);
              const when = m && fmtFull(m.starts_at);
              const { title, value } = RECORD[r.kind];
              return (
                <Row
                  key={r.kind}
                  testID={`record-${r.kind}`}
                  left={<IconBadge name={RECORD_ICON[r.kind]} ink={c.accentInk} />}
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
              // senza voti non c'e' un miglior giocatore: si mostra il primo premio che c'e'
              const list = awardList(awards);
              const best = list.find((a) => a.kind === 'best_player') ?? list[0];
              const winner = best && member(best.who[0]);
              return <Row key={season.id} left={winner ? <PlayerCard compact player={playerOf(winner)} stats={career.get(winner.id)} card={cardOf(winner.id)} width={62} /> : <IconBadge name="trophy" />} title={season.name} subtitle={best ? `${joinNames(best.who.map(name))}, ${AWARD_NAME[best.kind].toLowerCase()}` : 'Senza premi'} onPress={() => router.push(`/season/${season.id}`)} />;
            })}
          </Group>
        </Section>
      )}
    </Screen>
  );
}
