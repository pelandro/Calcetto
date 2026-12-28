import { useMutation, useMutationState } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TeamDot } from '@/components/match/Score';
import { VoteRail } from '@/components/match/VoteRail';
import { BALLOT, newId, type BallotVars } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { VOTE_PROMISE, visibilityOf } from '@/domain/permissions';
import { ROLE_NAME } from '@/domain/roles';
import type { Side } from '@/domain/types';
import type { AppError } from '@/lib/errors';
import { count } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useDraft } from '@/state/useDraft';
import { radius, useTheme } from '@/theme';
import { ActionBar, Button } from '@/ui/Button';
import { Empty, Loading, Skeleton, useOnline, useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Vote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useMatch(id);
  const { data } = query;
  const { loading, essential } = useLeagueData();
  const draft = useDraft<Record<string, number>>(`tt.vote.${id}`);
  const online = useOnline();
  const sending = useMutationState({ filters: { mutationKey: BALLOT, status: 'pending' }, select: (m) => m.state.variables as BallotVars }).some((v) => v?.matchId === id);

  if (!data || loading || draft.value === undefined) return <Screen><Loading of={[query, ...essential]}><Skeleton height={90} /><Skeleton height={90} /><Skeleton height={90} /></Loading></Screen>;
  if (sending && !online) return <Screen><Empty icon="offline" title="Voti pronti" body="Li ho salvati sul telefono: partono da soli appena torni online." action="Torna alla partita" onAction={() => router.back()} /></Screen>;
  if (!data.voting.some((v) => v.i_must_vote)) {
    const closed = data.match.status !== 'voting';
    return (
      <Screen>
        <Empty
          icon="check"
          title={closed ? 'La votazione è chiusa' : 'Hai già votato'}
          body={closed ? 'Le pagelle sono pubblicate.' : 'Le medie escono quando hanno votato tutti, o allo scadere del tempo.'}
          action="Vai alla partita"
          onAction={() => router.dismissTo(`/match/${id}`)}
        />
      </Screen>
    );
  }
  return <Ballot d={data} draft={draft} />;
}

function Ballot({ d, draft }: { d: MatchDetail; draft: ReturnType<typeof useDraft<Record<string, number>>> }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { league, me } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const request = useRef(newId());
  const visibility = visibilityOf(d.match);

  const mySide = d.roster.find((r) => r.member_id === me.id)?.team ?? 'A';
  const targets = d.voting.filter((v) => v.i_must_vote).map((v) => v.member_id);
  const entry = new Map(d.roster.map((r) => [r.member_id, r]));
  const votes = Object.fromEntries(Object.entries(draft.value ?? {}).filter(([k]) => targets.includes(k)));
  const given = Object.keys(votes).length;
  const missing = targets.length - given;

  const { update } = draft;
  const vote = useCallback((id: string, v: number) => update((d) => ({ ...d, [id]: v })), [update]);

  const send = useMutation<unknown, AppError, BallotVars>({
    mutationKey: BALLOT,
    onSuccess: () => {
      void draft.clear();
      toast('Voti inviati');
      router.dismissTo(`/match/${d.match.id}`);
    },
    onError: (e) => toast(e.message, 'error'),
  });

  const detail = (id: string) => {
    const r = entry.get(id);
    const goals = d.goals.filter((g) => g.scorer_id === id && !g.own_goal).length;
    const assists = d.goals.filter((g) => g.assist_id === id).length;
    const role = r?.played_role ?? 'JOL';
    // con gol e assist il ruolo si abbrevia: la riga deve starci intera
    return [goals || assists ? role : ROLE_NAME[role], goals ? `${goals} gol` : '', assists ? `${assists} assist` : ''].filter(Boolean).join(', ');
  };
  const group = (s: Side) => {
    const ids = targets.filter((id) => entry.get(id)?.team === s).sort((a, b) => name(a).localeCompare(name(b), 'it'));
    if (!ids.length) return null;
    return (
      <View key={s} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <TeamDot side={s} size={16} />
          <Text v="heading">{s === 'A' ? d.match.team_a_name : d.match.team_b_name}</Text>
          <Text v="small" tone="dim">{s === mySide ? 'La tua squadra' : 'Gli avversari'}</Text>
        </View>
        <View style={{ backgroundColor: c.surface, borderRadius: radius.surface, paddingHorizontal: 18, paddingVertical: 20, gap: 28 }}>
          {ids.map((id) => {
            const m = member(id);
            return m ? <VoteRail key={id} member={m} detail={detail(id)} value={votes[id]} onChange={vote} /> : null;
          })}
        </View>
      </View>
    );
  };

  return (
    <Screen
      contentStyle={{ gap: 30 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          <View accessible accessibilityLabel={`${given} voti su ${targets.length}`} style={{ flexDirection: 'row', gap: 4 }}>
            {targets.map((id) => <View key={id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: votes[id] !== undefined ? c.accentInk : c.raised }} />)}
          </View>
          <Button
            testID="send-votes"
            title={missing ? `${missing === 1 ? 'Manca' : 'Mancano'} ${count(missing, 'voto', 'voti')}` : 'Invia i voti'}
            disabled={missing > 0}
            busy={send.isPending}
            onPress={() => send.mutate({ leagueId: league.id, matchId: d.match.id, requestId: request.current, votes, visibility })}
          />
          <Text testID="vote-promise" v="small" tone="dim" center>{VOTE_PROMISE[visibility]} Una volta inviati non si cambiano.</Text>
        </ActionBar>
      }>
      {group(mySide)}
      {group(mySide === 'A' ? 'B' : 'A')}
    </Screen>
  );
}
