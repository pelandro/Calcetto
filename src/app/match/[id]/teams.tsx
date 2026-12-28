import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineupEditor } from '@/components/match/LineupEditor';
import { api, useAction } from '@/data/actions';
import { attendance, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { autoLineup, currentLineup, placed, playedRoles, reconcile, sidesOf, type Lineup } from '@/domain/lineup';
import { balancedSplit, randomSplit, strength, type Candidate } from '@/domain/teams';
import type { Side } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { thud } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { ActionBar, Button } from '@/ui/Button';
import { ToggleRow } from '@/ui/controls';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

export default function Teams() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useMatch(id);
  const { data } = query;
  const { loading, essential } = useLeagueData();
  if (!data || loading) return <Screen><Loading of={[query, ...essential]}><Skeleton height={420} /></Loading></Screen>;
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

  const [start] = useState(() => currentLineup(m, squad, skills));
  const [edited, setLineup] = useState<Lineup>(start.lineup);
  // chi conferma o da' forfait mentre si fa la formazione entra o esce da solo
  const lineup = reconcile(edited, ids, skills);

  // la prima volta l'avviso parte sempre; ritoccandola si puo' provare senza far suonare i telefoni
  const { published } = start;
  const [notify, setNotify] = useState(true);

  const roles = playedRoles(lineup, skills);
  const candidates: Candidate[] = ids.map((id) => ({ id, overall: career.get(id)?.overall ?? null, role: skills(id).role }));
  const save = useAction(() => api.saveTeams(m, lineup, roles, !published || notify), {
    leagueId: league.id,
    onSuccess: () => { toast(published ? 'Formazione aggiornata' : 'Formazione pubblicata'); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });

  if (!ids.length) return <Screen><Empty icon="users" title="Non c'è ancora nessuno" body="La formazione si fa con chi ha confermato." /></Screen>;

  const split = (fn: typeof randomSplit) => {
    thud();
    const sides = fn(candidates);
    setLineup(autoLineup(ids.filter((id) => sides[id] === 'A'), lineup.formation, skills, ids.filter((id) => sides[id] === 'B')));
  };
  const among = lineup.others.length > 1;
  return (
    <Screen
      contentStyle={{ gap: 26 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          <Button testID="save-teams" title={published ? 'Salva la formazione' : 'Pubblica la formazione'} busy={save.busy} disabled={placed(lineup).length === lineup.others.length} onPress={() => save.run()} />
        </ActionBar>
      }>
      <LineupEditor lineup={lineup} onChange={setLineup} opponent={m.team_b_name} />
      {among ? (
        <Section title="Fra di voi">
          <Balance candidates={candidates} sides={sidesOf(lineup)} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button testID="balance" small kind="secondary" icon="scale" title="Equilibra" onPress={() => split(balancedSplit)} style={{ flex: 1 }} />
            <Button testID="random" small kind="secondary" icon="dice" title="A sorte" onPress={() => split(randomSplit)} style={{ flex: 1 }} />
          </View>
          <Button testID="together" small kind="plain" title="Tutti nella nostra squadra" onPress={() => setLineup(autoLineup(ids, lineup.formation, skills))} />
        </Section>
      ) : ids.length > 3 && (
        <Group><Row testID="split" icon="scale" title="Giocate fra di voi?" subtitle="Divide i presenti in due squadre pari" chevron={false} onPress={() => split(balancedSplit)} /></Group>
      )}
      {published && <Group><ToggleRow title="Avvisa chi è toccato dal cambio" subtitle="Solo chi entra in squadra o passa dall'altra parte." value={notify} onChange={setNotify} /></Group>}
    </Screen>
  );
}

/** Forza media a confronto. La barra si sposta verso la squadra piu' forte. */
function Balance({ candidates, sides }: { candidates: Candidate[]; sides: Record<string, Side> }) {
  const { c } = useTheme();
  const a = strength(candidates.filter((x) => sides[x.id] === 'A'), candidates);
  const b = strength(candidates.filter((x) => sides[x.id] === 'B'), candidates);
  if (a === null || b === null) return <Text v="small" tone="dim">Nessuno ha ancora un Overall: «Equilibra» distribuisce i ruoli.</Text>;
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
        <View style={{ flex: share, borderRadius: 4, backgroundColor: c.teamA, borderWidth: 1.5, borderColor: c.chalkStrong }} />
        <View style={{ flex: 1 - share, borderRadius: 4, backgroundColor: c.teamB, borderWidth: 1.5, borderColor: c.dim }} />
      </View>
    </View>
  );
}
