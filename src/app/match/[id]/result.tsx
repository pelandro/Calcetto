import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TeamDot } from '@/components/match/Score';
import { TeamBoard } from '@/components/match/TeamBoard';
import { api, newId, useAction } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { addGoal, assignSide, removeGoal, resultProblem, scoreOf, setAssist, type ResultDraft } from '@/domain/result';
import type { Role, Side } from '@/domain/types';
import { success, thud, tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useDraft } from '@/state/useDraft';
import { radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { ActionBar, Button, IconButton } from '@/ui/Button';
import { Chip, Segmented } from '@/ui/controls';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Nella bozza c'e' anche la versione da cui si e' partiti, per non riproporre dati superati. */
interface Saved { version: number; draft: ResultDraft }

export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useMatch(id);
  const { data } = query;
  const { loading, essential } = useLeagueData();
  const saved = useDraft<Saved>(`tt.result.${id}`);
  if (!data || loading || saved.value === undefined) return <Screen><Loading of={[query, ...essential]}><Skeleton height={420} /></Loading></Screen>;
  return <Editor d={data} saved={saved} />;
}

function fromMatch(d: MatchDetail): ResultDraft {
  const recorded = d.match.score_a !== null;
  const people = d.roster.filter((r) => r.team && (recorded ? r.played : r.in_squad));
  const by = (s: Side) => d.goals.filter((g) => g.team === s).length;
  return {
    sides: Object.fromEntries(people.map((r) => [r.member_id, r.team!])),
    roles: Object.fromEntries(d.roster.filter((r) => r.played_role).map((r) => [r.member_id, r.played_role!])),
    goals: d.goals.map(({ team, scorer_id, assist_id, own_goal }) => ({ team, scorer_id, assist_id, own_goal })),
    unknown: { A: Math.max(0, (d.match.score_a ?? 0) - by('A')), B: Math.max(0, (d.match.score_b ?? 0) - by('B')) },
  };
}

function Editor({ d, saved }: { d: MatchDetail; saved: ReturnType<typeof useDraft<Saved>> }) {
  const m = d.match;
  const correcting = m.status !== 'scheduled';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { league } = useCurrentLeague();
  const { active, member } = useLeagueData();
  const request = useRef(newId());

  const draft = saved.value?.version === m.version ? saved.value.draft : fromMatch(d);
  const set = (next: ResultDraft) => saved.save({ version: m.version, draft: next });
  // se la partita e' cambiata sotto i piedi la bozza locale e' superata: si riparte dai dati nuovi, dicendolo
  const stale = !!saved.value && saved.value.version !== m.version;
  const warned = useRef(false);
  useEffect(() => {
    if (stale && !warned.current) {
      warned.current = true;
      toast('La partita è cambiata nel frattempo: riparti dai dati aggiornati.', 'error');
    }
  }, [stale, toast]);

  const placed = Object.keys(draft.sides).length > 0;
  const [step, setStep] = useState<'teams' | 'goals'>(placed ? 'goals' : 'teams');
  // indice del gol appena segnato, in attesa dell'assist
  const [asking, setAsking] = useState<number | null>(null);
  const goal = step === 'goals' && asking !== null ? draft.goals[asking] : undefined;
  const roleOf = (id: string): Role => draft.roles[id] ?? member(id)?.primary_role ?? 'JOL';
  const names = { A: m.team_a_name, B: m.team_b_name };
  const score = scoreOf(draft);
  const problem = resultProblem(draft);

  const save = useAction(
    () => api.saveResult(m.id, m.version, request.current, score, Object.entries(draft.sides).map(([member_id, team]) => ({ member_id, team, role: roleOf(member_id) })), draft.goals),
    {
      leagueId: league.id,
      onSuccess: () => {
        void saved.clear();
        toast(correcting ? 'Risultato corretto' : 'Risultato salvato, si vota');
        router.dismissTo(`/match/${m.id}`);
      },
      onError: (e) => toast(e.message, 'error'),
    },
  );

  // prima chi aveva detto di esserci, poi il resto della lega
  const answered = new Map(d.roster.map((r) => [r.member_id, r]));
  const bench = active.map((p) => p.id).filter((id) => !draft.sides[id]).sort((a, b) => Number(!!answered.get(b)?.in_squad) - Number(!!answered.get(a)?.in_squad));

  return (
    <Screen
      contentStyle={{ gap: 20 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          {goal ? (
            <AssistPicker
              scorer={goal.scorer_id}
              chosen={goal.assist_id}
              mates={Object.keys(draft.sides).filter((id) => draft.sides[id] === goal.team && id !== goal.scorer_id)}
              onPick={(id) => { set(setAssist(draft, asking!, id)); setAsking(null); }}
            />
          ) : step === 'teams' && !correcting ? (
            <Button testID="to-goals" title="Vai ai gol" disabled={!!problem} onPress={() => setStep('goals')} />
          ) : (
            <Button testID="save-result" title={correcting ? 'Salva le correzioni' : 'Salva e apri le pagelle'} busy={save.busy} disabled={!!problem} onPress={() => save.run()} />
          )}
          {problem && <Text v="small" tone="dim" center>{problem}</Text>}
        </ActionBar>
      }>
      <Stack.Screen options={{ title: correcting ? 'Correggi risultato' : 'Risultato' }} />
      <Segmented value={step} onChange={setStep} options={[{ value: 'teams', label: 'Chi ha giocato' }, { value: 'goals', label: 'Gol' }]} />
      {step === 'teams' ? (
        <TeamBoard
          sides={draft.sides}
          roles={Object.fromEntries(Object.keys(draft.sides).map((id) => [id, roleOf(id)]))}
          bench={bench}
          benchTitle={placed ? 'Ha giocato anche' : 'Chi ha giocato?'}
          names={names}
          onSide={(id, s) => set(assignSide(draft, id, s))}
          onRole={(id, r) => set({ ...draft, roles: { ...draft.roles, [id]: r } })}
        />
      ) : (
        <Goals draft={draft} set={set} names={names} score={score} setAsking={setAsking} />
      )}
      {step === 'goals' && correcting && m.status === 'closed' && (
        <Text v="small" tone="dim">Le pagelle restano valide. Se togli un giocatore, i voti che ha dato e ricevuto in questa partita vengono eliminati.</Text>
      )}
    </Screen>
  );
}

function Goals({ draft, set, names, score, setAsking }: { setAsking: (i: number | null) => void; draft: ResultDraft; set: (d: ResultDraft) => void; names: Record<Side, string>; score: Record<Side, number> }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const [own, setOwn] = useState(false);
  const idsOf = (s: Side) => Object.keys(draft.sides).filter((id) => draft.sides[id] === s).sort((a, b) => name(a).localeCompare(name(b), 'it'));

  const scored = (id: string) => {
    thud();
    const next = addGoal(draft, id, own);
    set(next);
    setAsking(own ? null : next.goals.length - 1);
    setOwn(false);
  };
  const unknown = (s: Side, by: number) => {
    tick();
    set({ ...draft, unknown: { ...draft.unknown, [s]: Math.max(0, draft.unknown[s] + by) } });
  };

  const column = (s: Side) => (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><TeamDot side={s} /><Text v="smallStrong" numberOfLines={1}>{names[s]}</Text></View>
        <Text testID={`score-${s}`} v="hero" tabular style={{ fontSize: 88, lineHeight: 92 }}>{score[s]}</Text>
      </View>
      {idsOf(s).map((id) => {
        const n = draft.goals.filter((g) => g.scorer_id === id && !g.own_goal).length;
        return (
          <Pressable
            key={id}
            testID={`goal-${name(id)}`}
            accessibilityRole="button"
            accessibilityLabel={`${own ? 'Autogol' : 'Gol'} di ${name(id)}`}
            onPress={() => scored(id)}
            style={({ pressed }) => [styles.player, { backgroundColor: pressed ? c.raised : c.surface }, own && { borderColor: c.warm }]}>
            <Avatar member={member(id)} size={32} />
            <Text v="smallStrong" numberOfLines={1} style={{ flex: 1 }}>{name(id)}</Text>
            {n > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="ball" size={15} color={c.accentInk} />{n > 1 && <Text v="smallStrong" tone="accentInk">{n}</Text>}</View>}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ gap: 20 }}>
      <Text v="small" tone="dim" center>{own ? 'Tocca chi ha fatto autogol.' : 'Tocca chi ha segnato, un tocco per ogni gol.'}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>{column('A')}{column('B')}</View>
      <View style={{ alignItems: 'center' }}><Chip testID="own-goal" label="Autogol" on={own} onPress={() => { setOwn(!own); setAsking(null); }} /></View>

      {draft.goals.length > 0 && (
        <Section title="Gol inseriti">
          <Group>
            {draft.goals.map((g, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingLeft: 18, paddingRight: 8 }}>
                <TeamDot side={g.team} />
                <Pressable accessibilityRole="button" accessibilityHint={g.own_goal ? undefined : 'Cambia assist'} disabled={g.own_goal} onPress={() => setAsking(i)} style={{ flex: 1 }}>
                  <Text v="strong" numberOfLines={1}>{name(g.scorer_id)}</Text>
                  <Text v="small" tone="dim" numberOfLines={1}>{g.own_goal ? 'Autogol' : g.assist_id ? `Assist di ${name(g.assist_id)}` : 'Senza assist'}</Text>
                </Pressable>
                <IconButton testID={`remove-goal-${i}`} icon="trash" label={`Togli il gol di ${name(g.scorer_id)}`} color={c.faint} onPress={() => { tick(); setAsking(null); set(removeGoal(draft, i)); }} />
              </View>
            ))}
          </Group>
        </Section>
      )}

      <Section title="Gol senza autore">
        <Text v="small" tone="dim">Quelli di cui nessuno ricorda chi ha segnato: contano nel risultato.</Text>
        <Group>
          {(['A', 'B'] as const).map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingLeft: 18, paddingRight: 10 }}>
              <TeamDot side={s} />
              <Text v="strong" style={{ flex: 1 }} numberOfLines={1}>{names[s]}</Text>
              <IconButton icon="minus" filled label={`Un gol in meno a ${names[s]}`} disabled={!draft.unknown[s]} onPress={() => unknown(s, -1)} />
              <Text v="heading" center tabular style={{ minWidth: 32 }}>{draft.unknown[s]}</Text>
              <IconButton testID={`unknown-${s}`} icon="plus" filled label={`Un gol in più a ${names[s]}`} onPress={() => unknown(s, 1)} />
            </View>
          ))}
        </Group>
      </Section>
    </View>
  );
}

/** Appare al posto del pulsante di salvataggio, sotto il pollice che ha appena toccato il marcatore. */
function AssistPicker({ scorer, chosen, mates, onPick }: { scorer: string; chosen: string | null; mates: string[]; onPick: (id: string | null) => void }) {
  const { c } = useTheme();
  const { name } = useLeagueData();
  return (
    <View testID="assist" accessibilityLiveRegion="polite" style={{ gap: 10 }}>
      <Text v="label">Gol di {name(scorer)}. Assist di</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[...mates].sort((a, b) => name(a).localeCompare(name(b), 'it')).map((id) => (
          <Pressable
            key={id}
            testID={`assist-${name(id)}`}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen === id }}
            onPress={() => { success(); onPick(id); }}
            style={({ pressed }) => [styles.assist, { backgroundColor: chosen === id ? c.accent : c.raised }, pressed && { opacity: 0.6 }]}>
            <Text v="smallStrong" style={{ color: chosen === id ? c.onAccent : c.text }}>{name(id)}</Text>
          </Pressable>
        ))}
        <Pressable testID="assist-none" accessibilityRole="button" onPress={() => { tick(); onPick(null); }} style={({ pressed }) => [styles.assist, { borderWidth: 1.5, borderColor: c.chalkStrong }, pressed && { opacity: 0.6 }]}>
          <Text v="smallStrong">Nessuno</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  player: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 52, paddingHorizontal: 10, borderRadius: radius.control, borderWidth: 1.5, borderColor: 'transparent' },
  assist: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
