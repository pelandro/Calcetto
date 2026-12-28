import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TeamBoard } from '@/components/match/TeamBoard';
import { api, useAction } from '@/data/actions';
import { attendance, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { balancedSplit, randomSplit, strength, type Candidate } from '@/domain/teams';
import type { Role, Side } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { thud } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { ActionBar, Button } from '@/ui/Button';
import { ToggleRow } from '@/ui/controls';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group } from '@/ui/List';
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
  const { member, career } = useLeagueData();
  const toast = useToast();
  const squad = attendance(d.roster, me.id).squad.map((r) => r.member_id);

  const [sides, setSides] = useState<Record<string, Side>>(() => Object.fromEntries(d.roster.filter((r) => r.team).map((r) => [r.member_id, r.team!])));
  const [names, setNames] = useState<Record<Side, string>>({ A: m.team_a_name, B: m.team_b_name });
  const [chosenRoles, setRoles] = useState<Record<string, Role>>(() => Object.fromEntries(d.roster.filter((r) => r.played_role).map((r) => [r.member_id, r.played_role!])));

  // la prima volta l'avviso parte sempre; ritoccandole si puo' provare senza far suonare i telefoni
  const published = d.roster.some((r) => r.team);
  const [notify, setNotify] = useState(true);

  const roleOf = (id: string): Role => chosenRoles[id] ?? member(id)?.primary_role ?? 'JOL';
  const candidates: Candidate[] = squad.map((id) => ({ id, overall: career.get(id)?.overall ?? null, role: roleOf(id) }));
  // chi ha dato forfait mentre si facevano le squadre esce da solo
  const current = Object.fromEntries(Object.entries(sides).filter(([id]) => squad.includes(id)));
  const roles = Object.fromEntries(squad.map((id) => [id, roleOf(id)]));

  const save = useAction(
    (s: Record<string, Side>) => api.saveTeams(m.id, m.version, Object.keys(s).filter((k) => s[k] === 'A'), Object.keys(s).filter((k) => s[k] === 'B'), { A: names.A.trim() || 'Chiari', B: names.B.trim() || 'Scuri' }, Object.fromEntries(Object.keys(s).map((k) => [k, roleOf(k)])), !published || notify),
    { leagueId: league.id, onSuccess: () => { toast(published ? 'Squadre aggiornate' : 'Squadre pubblicate'); router.back(); }, onError: (e) => toast(e.message, 'error') },
  );

  if (squad.length < 2) return <Screen><Empty icon="users" title="Siete ancora in pochi" body="Servono almeno due confermati per fare le squadre." /></Screen>;

  const split = (fn: typeof randomSplit) => { thud(); setSides(fn(candidates)); };
  return (
    <Screen
      contentStyle={{ gap: 18 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          <Button testID="save-teams" title={published ? 'Salva le squadre' : 'Pubblica le squadre'} busy={save.busy} disabled={!Object.keys(current).length} onPress={() => save.run(current)} />
        </ActionBar>
      }>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button testID="balance" small kind="secondary" icon="scale" title="Equilibra" onPress={() => split(balancedSplit)} style={{ flex: 1 }} />
        <Button testID="random" small kind="secondary" icon="dice" title="A sorte" onPress={() => split(randomSplit)} style={{ flex: 1 }} />
      </View>
      <Balance candidates={candidates} sides={current} />
      <TeamBoard
        sides={current}
        roles={roles}
        bench={squad.filter((id) => !current[id])}
        benchTitle="Da schierare"
        names={names}
        onName={(s, v) => setNames((n) => ({ ...n, [s]: v }))}
        onSide={(id, s) => setSides(({ [id]: _old, ...rest }) => (s ? { ...rest, [id]: s } : rest))}
        onRole={(id, r) => setRoles((x) => ({ ...x, [id]: r }))}
      />
      <Text v="small" tone="dim">{Object.keys(current).length ? 'Tocca un giocatore per mandarlo dall\'altra parte, il ruolo per cambiarlo solo in questa partita.' : 'Falle fare all\'app, oppure tocca i nomi uno alla volta.'}</Text>
      {published && <Group><ToggleRow title="Avvisa chi è toccato dal cambio" subtitle="Solo chi entra in una squadra o passa all'altra." value={notify} onChange={setNotify} /></Group>}
    </Screen>
  );
}

/** Forza media a confronto. La barra si sposta verso la squadra piu' forte. */
function Balance({ candidates, sides }: { candidates: Candidate[]; sides: Record<string, Side> }) {
  const { c } = useTheme();
  const a = strength(candidates.filter((x) => sides[x.id] === 'A'), candidates);
  const b = strength(candidates.filter((x) => sides[x.id] === 'B'), candidates);
  if (a === null || b === null) {
    return candidates.every((x) => x.overall === null) ? <Text v="small" tone="dim">Nessuno ha ancora un Overall: «Equilibra» distribuisce i ruoli.</Text> : null;
  }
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
