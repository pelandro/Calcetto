import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineupEditor } from '@/components/match/LineupEditor';
import { teamColor } from '@/components/match/Score';
import { api, useAction } from '@/data/actions';
import { attendance, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { autoLineup, currentLineup, pairLineup, perSide, placed, playedRoles, reconcile, sidesOf, type Lineup } from '@/domain/lineup';
import { balancedSplit, randomSplit, strength, type Candidate, type Split } from '@/domain/teams';
import type { Side } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { thud } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { ActionBar, Button } from '@/ui/Button';
import { ToggleRow } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';
import { useLeaveGuard } from '@/ui/useLeaveGuard';

export default function Teams() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useMatch(id);
  const { data } = query;
  const { loading, essential } = useLeagueData();
  if (!data || loading) return <Screen loading><Loading of={[query, ...essential]}><Skeleton height={420} /></Loading></Screen>;
  return <Editor d={data} />;
}

function Editor({ d }: { d: MatchDetail }) {
  const m = d.match;
  const insets = useSafeAreaInsets();
  const { league, me } = useCurrentLeague();
  const { career, skills } = useLeagueData();
  const toast = useToast();
  const { squad } = attendance(d.roster, me.id);
  const ids = squad.map((r) => r.member_id);

  const [start] = useState(() => {
    const now = currentLineup(m, squad, skills);
    if (now.published || !m.internal || ids.length < 2) return now;
    const sides = balancedSplit(ids.map((id) => ({ id, overall: career.get(id)?.overall ?? null, role: skills(id).role })));
    const team = (s: Side) => ids.filter((id) => sides[id] === s);
    return { published: false, lineup: pairLineup(team('A'), team('B'), perSide(m), skills) };
  });
  const [edited, setLineup] = useState<Lineup>(start.lineup);
  const leave = useLeaveGuard(edited !== start.lineup);
  // chi conferma o da' forfait mentre si fa la formazione entra o esce da solo
  const lineup = reconcile(edited, ids, skills);

  // la prima volta l'avviso parte sempre; ritoccandola si puo' provare senza far suonare i telefoni
  const { published } = start;
  const [notify, setNotify] = useState(true);

  const roles = playedRoles(lineup, skills);
  const candidates: Candidate[] = ids.map((id) => ({ id, overall: career.get(id)?.overall ?? null, role: skills(id).role }));
  const save = useAction(() => api.saveTeams(m, lineup, roles, !published || notify), {
    leagueId: league.id,
    onSuccess: () => { toast(published ? 'Formazione aggiornata' : m.internal ? 'Squadre pubblicate' : 'Formazione pubblicata'); leave(); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });
  // a parita' di equilibrio si cambiano i compagni rispetto all'ultima volta che si e' giocato fra di noi
  const { matches } = useLeagueData();
  const previous = useMatch(matches.find((x) => x.internal && x.id !== m.id && (x.status === 'closed' || x.status === 'voting'))?.id);
  const last: Split | undefined = previous.data && Object.fromEntries(previous.data.roster.flatMap((r) => (r.played && r.team ? [[r.member_id, r.team]] : [])));
  // una partita contro altri che diventa fra di noi: stesso giorno e stesso campo, due squadre
  const among = useAction(
    () => api.updateMatch(m.id, m.version, { starts_at: m.starts_at, duration: m.duration_min, venue: m.venue, address: m.address ?? '', max_players: m.max_players, notes: m.notes ?? '', fee_cents: m.fee_cents, opponent: '', internal: true }, false),
    { leagueId: league.id, onSuccess: () => split(balancedSplit, true), onError: (e) => toast(e.message, 'error') },
  );

  if (!ids.length) return <Screen><Empty icon="users" title="Non c'è ancora nessuno" body="La formazione si fa con chi ha confermato." /></Screen>;

  const split = (fn: typeof balancedSplit, two = !!lineup.rival) => {
    thud();
    const sides = fn(candidates, Math.random, last);
    const team = (s: Side) => ids.filter((id) => sides[id] === s);
    setLineup(two ? pairLineup(team('A'), team('B'), perSide(m), skills) : autoLineup(team('A'), lineup.formation, skills, team('B')));
  };
  const mixed = !!lineup.rival || lineup.others.length > 1;
  return (
    <Screen
      contentStyle={{ gap: 26 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          <Button testID="save-teams" title={m.internal ? (published ? 'Salva le squadre' : 'Pubblica le squadre') : published ? 'Salva la formazione' : 'Pubblica la formazione'} busy={save.busy} disabled={placed(lineup).length === lineup.others.length} onPress={() => save.run()} />
        </ActionBar>
      }>
      <Stack.Screen options={{ title: m.internal ? 'Squadre' : 'Formazione' }} />
      <LineupEditor lineup={lineup} onChange={setLineup} teams={{ A: m.team_a_name, B: m.team_b_name }} />
      {mixed ? (
        <Section title="Equilibrio">
          <Balance candidates={candidates} sides={sidesOf(lineup)} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button testID="balance" small kind="secondary" icon="scale" title="Equilibra" onPress={() => split(balancedSplit)} style={{ flex: 1 }} />
            <Button testID="random" small kind="secondary" icon="dice" title="A sorte" onPress={() => split(randomSplit)} style={{ flex: 1 }} />
          </View>
          {!lineup.rival && <Button testID="together" small kind="plain" title="Tutti nella nostra squadra" onPress={() => setLineup(autoLineup(ids, lineup.formation, skills))} />}
        </Section>
      ) : ids.length > 3 && !m.internal && (
        <Group><Row testID="split" icon="scale" title="Giocate fra di voi?" subtitle={candidates.some((x) => x.overall !== null) ? 'Diventa una partita fra di noi, con due squadre pari' : 'Diventa una partita fra di noi, con i ruoli divisi fra due squadre'} chevron={false}
          onPress={() => confirm('Giocate fra di voi?', 'La partita diventa «fra di noi»: due squadre nostre, Chiari e Scuri, ognuna con il suo campo.', 'Fai le squadre', () => among.run(), false)} /></Group>
      )}
      {published && <Group><ToggleRow title="Avvisa chi è toccato dal cambio" subtitle="Solo chi entra in squadra o passa dall'altra parte." value={notify} onChange={setNotify} /></Group>}
    </Screen>
  );
}

/** Forza media a confronto. La barra si sposta verso la squadra piu' forte. */
function Balance({ candidates, sides }: { candidates: Candidate[]; sides: Record<string, Side> }) {
  const a = strength(candidates.filter((x) => sides[x.id] === 'A'), candidates);
  const b = strength(candidates.filter((x) => sides[x.id] === 'B'), candidates);
  if (a === null || b === null) return <Text v="small" tone="dim">Nessuno ha ancora ricevuto voti: «Equilibra» distribuisce i ruoli.</Text>;
  const gap = Math.abs(a - b);
  // 6 punti di scarto medio sono gia' una partita a senso unico
  const share = 0.5 + Math.max(-0.45, Math.min(0.45, (a - b) / 12));
  const verdict = gap < 0.75 ? 'Squadre pari' : gap < 2 ? 'Leggero vantaggio' : gap < 4 ? 'Una è più forte' : 'Partita sbilanciata';
  return (
    <View accessible accessibilityLabel={`Overall medio ${fmtFixed(a, 1)} contro ${fmtFixed(b, 1)}. ${verdict}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Num size={27} style={{ flex: 1 }}>{fmtFixed(a, 1)}</Num>
        <Text v="small" tone={gap < 2 ? 'dim' : 'warm'}>{verdict}</Text>
        <Num size={27} style={{ flex: 1, textAlign: 'right' }}>{fmtFixed(b, 1)}</Num>
      </View>
      <View style={{ flexDirection: 'row', height: 12, gap: 3 }}>
        <View style={[{ flex: share, borderRadius: 4, borderWidth: 1.5 }, teamColor('A')]} />
        <View style={[{ flex: 1 - share, borderRadius: 4, borderWidth: 1.5 }, teamColor('B')]} />
      </View>
    </View>
  );
}
