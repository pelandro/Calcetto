import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useMatch } from '@/data/hooks';
import { votesQuery } from '@/data/queries';
import { canSeeVotes, visibilityOf } from '@/domain/permissions';
import { groupVotes } from '@/domain/votes';
import { count, fmtVote } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme, voteColor } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Segmented } from '@/ui/controls';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** I voti vanno di mezzo in mezzo: un decimale basta. */
const half = (v: number) => (v === 10 ? '10' : v.toFixed(1).replace('.', ','));

/** Chi ha dato quale voto. Lo apre chi amministra, o tutti se nella lega i voti sono palesi. */
export default function Votes() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, isAdmin } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [by, setBy] = useState<'target' | 'voter'>('target');
  const detail = useMatch(id);
  const m = detail.data?.match;
  const allowed = !!m && canSeeVotes(m, isAdmin);
  const query = useQuery({ ...votesQuery(league.id, id), enabled: allowed });

  if (m && !allowed) {
    return (
      <Screen>
        <Empty icon="lock" title={m.status === 'voting' ? 'Si sta ancora votando' : 'Voti riservati'} body={m.status === 'voting' ? 'I voti si vedono quando escono le pagelle.' : 'Di questa partita si vedono solo le medie.'} />
      </Screen>
    );
  }
  if (!m || !query.data) return <Screen loading><Loading of={[detail, query]}><Skeleton height={44} /><Skeleton height={180} /><Skeleton height={180} /></Loading></Screen>;

  // la media ricevuta e' quella delle pagelle, che conta anche le schede rimaste senza nome
  const official = new Map(detail.data!.ratings.map((r) => [r.member_id, r.rating]));
  const groups = groupVotes(query.data, by, name).map((g) => ({ ...g, avg: by === 'target' ? official.get(g.id) ?? g.avg : g.avg }));
  const received = detail.data!.ratings.reduce((n, r) => n + r.votes_count, 0);
  const hidden = received > query.data.length;
  const column = width < 360 ? '100%' : '50%';

  return (
    <Screen refresh>
      <Text tone="dim">
        {visibilityOf(m) === 'everyone' ? 'In questa partita i voti sono palesi: li vede tutta la lega.' : 'Li vedono solo gli admin. Chi ha votato lo sapeva prima di inviare.'}
        {hidden && groups.length > 0 && ' Manca qualche scheda: chi l\'ha inviata da una versione vecchia dell\'app, o ha eliminato l\'account, resta senza nome.'}
      </Text>
      {!groups.length ? (
        <Empty icon="lock" title="Nessun voto da mostrare" body="Le schede di questa partita sono state inviate con la promessa che restassero segrete." />
      ) : (
        <>
          <Segmented value={by} onChange={setBy} options={[{ value: 'target', label: 'Voti ricevuti' }, { value: 'voter', label: 'Voti dati' }]} />
          {groups.map((g) => (
            <Section card key={g.id} gap={10}>
              <View testID={`votes-${name(g.id)}`} accessible accessibilityLabel={`${name(g.id)}, media ${fmtVote(g.avg)}. ${g.votes.map((v) => `${name(v.id)} ${half(v.score)}`).join(', ')}`} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar member={member(g.id)} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text v="strong" numberOfLines={1}>{name(g.id)}</Text>
                    <Text v="small" tone="dim">{by === 'target' ? 'Ha ricevuto' : 'Ha dato'} {count(g.votes.length, 'voto', 'voti')}{hidden && by === 'target' ? ' con un nome' : ''}, media {fmtVote(g.avg)}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -10 }}>
                  {g.votes.map((v) => (
                    <View key={v.id} style={{ width: column, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, minHeight: 34 }}>
                      <Text v="small" numberOfLines={1} style={{ flex: 1 }}>{name(v.id)}</Text>
                      <Num size={21} color={voteColor(v.score, c)}>{half(v.score)}</Num>
                    </View>
                  ))}
                </View>
              </View>
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
}
