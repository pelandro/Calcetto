import { useMutation, useMutationState } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TeamDot } from '@/components/match/Score';
import { VoteRail } from '@/components/match/VoteRail';
import { api, BALLOT, newId, useAction, type BallotVars } from '@/data/actions';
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
  const toast = useToast();
  const { me } = useCurrentLeague();
  // chi ha gia' votato puo' correggere finche' la votazione e' aperta: si riparte dai voti mandati
  const [previous, setPrevious] = useState<string[] | null>(null);
  const reopen = useAction(() => api.myBallot(id), {
    onSuccess: (rows) => {
      draft.save(Object.fromEntries(rows.map((r) => [r.target_id, Number(r.score)])));
      setPrevious(rows.map((r) => r.target_id));
    },
    onError: (e) => toast(e.message, 'error'),
  });

  if (!data || loading || draft.value === undefined) return <Screen loading><Loading of={[query, ...essential]}><Skeleton height={90} /><Skeleton height={90} /><Skeleton height={90} /></Loading></Screen>;
  if (sending && !online) return <Screen><Empty icon="offline" title="Voti pronti" body="Li ho salvati sul telefono: partono da soli appena torni online." action="Torna alla partita" onAction={() => router.back()} /></Screen>;
  if (!previous && !data.voting.some((v) => v.i_must_vote)) {
    const closed = data.match.status !== 'voting';
    const mine = data.voting.find((v) => v.member_id === me.id);
    if (!closed && mine?.skipped) return <Skipped match={data.match.id} />;
    const voted = !!mine?.done;
    return (
      <Screen>
        <Empty
          icon="check"
          title={closed ? 'La votazione è chiusa' : 'Hai già votato'}
          body={closed ? 'La partita è chiusa.' : 'Le medie escono quando hanno finito tutti, o allo scadere del tempo. Fino ad allora puoi ripensarci.'}
          action="Vai alla partita"
          onAction={() => router.dismissTo(`/match/${id}`)}
        />
        {!closed && voted && <Button testID="edit-votes" kind="secondary" icon="edit" title="Cambia i miei voti" busy={reopen.busy} onPress={() => reopen.run()} />}
      </Screen>
    );
  }
  return <Ballot d={data} draft={draft} previous={previous} />;
}

/** Aveva detto "stavolta no": puo' ripensarci finche' la votazione e' aperta. */
function Skipped({ match }: { match: string }) {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const back = useAction(() => api.skipVote(match, false), { leagueId: league.id, onError: (e) => toast(e.message, 'error') });
  return (
    <Screen>
      <Empty icon="check" title="Stavolta non voti" body="Nessun problema: la partita conta lo stesso per presenze, gol e assist." action="Vai alla partita" onAction={() => router.dismissTo(`/match/${match}`)} />
      <Button testID="unskip-vote" kind="secondary" title="Ci ripenso, voto" busy={back.busy} onPress={() => back.run()} />
    </Screen>
  );
}

function Ballot({ d, draft, previous }: { d: MatchDetail; draft: ReturnType<typeof useDraft<Record<string, number>>>; previous: string[] | null }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { league, me } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const request = useRef(newId());
  const visibility = visibilityOf(d.match);

  const mySide = d.roster.find((r) => r.member_id === me.id)?.team ?? 'A';
  const entry = new Map(d.roster.map((r) => [r.member_id, r]));
  // correggendo: quelli votati l'altra volta (se sono ancora in campo) e chi si e' aggiunto dopo
  const targets = [...new Set([...(previous ?? []).filter((t) => entry.get(t)?.played), ...d.voting.filter((v) => v.i_must_vote).map((v) => v.member_id)])];
  const votes = Object.fromEntries(Object.entries(draft.value ?? {}).filter(([k]) => targets.includes(k)));
  const given = Object.keys(votes).length;
  const missing = targets.length - given;

  const { update } = draft;
  const vote = useCallback((id: string, v: number) => update((d) => ({ ...d, [id]: v })), [update]);

  const send = useMutation<unknown, AppError, BallotVars>({
    mutationKey: BALLOT,
    onSuccess: () => {
      void draft.clear();
      toast(previous ? 'Voti aggiornati' : 'Voti inviati');
      router.dismissTo(`/match/${d.match.id}`);
    },
    onError: (e) => toast(e.message, 'error'),
  });

  const skip = useAction(() => api.skipVote(d.match.id, true), {
    leagueId: league.id,
    onSuccess: () => { void draft.clear(); toast('Va bene, stavolta passi'); router.dismissTo(`/match/${d.match.id}`); },
    onError: (e) => toast(e.message, 'error'),
  });

  const detail = (id: string) => {
    const r = entry.get(id);
    const goals = d.goals.filter((g) => g.scorer_id === id && !g.own_goal).length;
    const assists = d.goals.filter((g) => g.assist_id === id).length + (r?.extra_assists ?? 0);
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
          <Text v="small" tone="dim">{s === mySide ? 'Con te' : 'Contro di te'}</Text>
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
            title={missing ? `${missing === 1 ? 'Manca' : 'Mancano'} ${count(missing, 'voto', 'voti')}` : previous ? 'Invia i nuovi voti' : 'Invia i voti'}
            disabled={missing > 0}
            busy={send.isPending}
            onPress={() => send.mutate({ leagueId: league.id, matchId: d.match.id, requestId: request.current, votes, visibility, replace: !!previous })}
          />
          <Text testID="vote-promise" v="small" tone="dim" center>{VOTE_PROMISE[visibility]} Si correggono finché la votazione è aperta.</Text>
          {!previous && <Button testID="skip-vote" small kind="plain" title="Stavolta non voto" busy={skip.busy} onPress={() => skip.run()} />}
        </ActionBar>
      }>
      {group(mySide)}
      {group(mySide === 'A' ? 'B' : 'A')}
    </Screen>
  );
}
