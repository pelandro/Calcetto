import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineupEditor } from '@/components/match/LineupEditor';
import { TeamDot, TeamShirt } from '@/components/match/Score';
import { api, newId, useAction } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { currentLineup, oursOf, placed, playedRoles, savedLineup, sidesOf, spotsOf, withThem, type SkillsOf } from '@/domain/lineup';
import { addGoal, addSolo, leftOut, removeGoal, removeSolo, resultProblem, resultStamp, scoreOf, setAssist, setUnknown, soloIn, soloOf, takenOff, withLineup, type ResultDraft } from '@/domain/result';
import type { Side } from '@/domain/types';
import { success, thud, tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useDraft } from '@/state/useDraft';
import { radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { ActionBar, Button, IconButton } from '@/ui/Button';
import { Chip, Segmented, Stepper } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Nella bozza c'e' anche l'impronta del risultato da cui si e' partiti, per non riproporre dati superati. */
interface Saved { base: string; draft: ResultDraft }

export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useMatch(id);
  const { data } = query;
  const { loading, essential } = useLeagueData();
  const saved = useDraft<Saved>(`tt.risultato.${id}`);
  if (!data || loading || saved.value === undefined) return <Screen loading><Loading of={[query, ...essential]}><Skeleton height={420} /></Loading></Screen>;
  return <Editor d={data} saved={saved} />;
}

/** Si parte da quello che c'e': il risultato gia' registrato, la formazione pubblicata, o i confermati ognuno nel suo ruolo. */
function fromMatch(d: MatchDetail, skills: SkillsOf): ResultDraft {
  const recorded = d.match.score_a !== null;
  const people = d.roster.filter((r) => (recorded ? r.played : r.in_squad)).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
  const teams = people.filter((r) => r.team);
  const by = (s: Side) => d.goals.filter((g) => g.team === s).length;
  return {
    lineup: teams.length ? savedLineup(d.match, teams, skills) : currentLineup(d.match, people, skills).lineup,
    goals: d.goals.map(({ team, scorer_id, assist_id, own_goal }) => ({ team, scorer_id, assist_id, own_goal })),
    unknown: { A: Math.max(0, (d.match.score_a ?? 0) - by('A')), B: Math.max(0, (d.match.score_b ?? 0) - by('B')) },
    solo: people.flatMap((r) => Array.from({ length: r.extra_assists ?? 0 }, () => ({ member_id: r.member_id, added: false }))),
  };
}

function Editor({ d, saved }: { d: MatchDetail; saved: ReturnType<typeof useDraft<Saved>> }) {
  const m = d.match;
  const correcting = m.status !== 'scheduled';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { league } = useCurrentLeague();
  const { c } = useTheme();
  const { active, name, skills } = useLeagueData();
  const request = useRef(newId());

  const base = resultStamp(d);
  // una bozza fatta prima che la partita diventasse (o smettesse di essere) «fra di noi» non vale piu'
  const usable = saved.value?.base === base && !!saved.value.draft.lineup.rival === !!m.internal;
  const draft = usable ? saved.value!.draft : fromMatch(d, skills);
  const set = (next: ResultDraft) => saved.save({ base, draft: next });
  // qualcun altro ha registrato o corretto il risultato: la bozza locale e' superata e si riparte dai dati nuovi, dicendolo
  const stale = !!saved.value && saved.value.base !== base;
  const warned = useRef(false);
  // dopo il proprio salvataggio il risultato cambia per forza: non e' una novita' da annunciare
  const sent = useRef(false);
  useEffect(() => {
    if (stale && !warned.current && !sent.current) {
      warned.current = true;
      toast('Il risultato è cambiato nel frattempo: riparti dai dati aggiornati.', 'error');
    }
  }, [stale, toast]);

  const sides = sidesOf(draft.lineup);
  const inside = placed(draft.lineup);
  // chi e' stato ripescato dopo le squadre va messo da una parte prima di contare i gol
  const without = correcting ? [] : leftOut(draft, d.roster);
  const [step, setStep] = useState<'teams' | 'goals'>(inside.length && (!without.length || saved.value) ? 'goals' : 'teams');
  // indice del gol appena segnato, in attesa dell'assist
  const [asking, setAsking] = useState<number | null>(null);
  const goal = step === 'goals' && asking !== null ? draft.goals[asking] : undefined;
  const names = { A: m.team_a_name, B: m.team_b_name };
  const score = scoreOf(draft);
  const problem = resultProblem(draft);

  const save = useAction(
    () => {
      const roles = playedRoles(draft.lineup, skills);
      const spots = spotsOf(draft.lineup);
      return api.saveResult(m.id, m.version, request.current, score, { a: draft.lineup.formation, b: draft.lineup.rival?.formation }, inside.map((id) => ({ member_id: id, team: sides[id], role: roles[id], spot: spots[id] ?? null, extra_assists: soloOf(draft, id) })), draft.goals);
    },
    {
      leagueId: league.id,
      onSuccess: () => {
        sent.current = true;
        void saved.clear();
        toast(correcting ? 'Risultato corretto' : 'Risultato salvato, si vota');
        router.dismissTo(`/match/${m.id}`);
      },
      onError: (e) => toast(e.message, 'error'),
    },
  );

  const publish = () => {
    const list = (ids: string[]) => ids.map(name).join(', ');
    const gone = takenOff(draft, d.roster);
    const result = `${names.A} ${score.A} - ${score.B} ${names.B}`;
    if (!correcting) {
      const body = [
        score.A + score.B === 0 && 'Non hai inserito nessun gol.',
        without.length > 0 && `${without.length === 1 ? 'Era confermato ma non risulta' : 'Erano confermati ma non risultano'} in campo: ${list(without)}.`,
        `${inside.length === 1 ? 'Ha giocato' : 'Hanno giocato in'} ${inside.length}. Si aprono subito le pagelle e tutti ricevono l'avviso.`,
      ];
      confirm(`${result}?`, body.filter(Boolean).join('\n\n'), 'Pubblica', () => save.run(), false);
    } else if (gone.length) {
      confirm('Togliere chi ha giocato?', `${list(gone)}: in questa partita non contano più presenza, gol e voti ricevuti. I voti tornano se ${gone.length === 1 ? 'lo' : 'li'} rimetti, i gol vanno reinseriti.`, 'Salva', () => save.run());
    } else save.run();
  };

  // prima chi aveva detto di esserci, poi il resto della lega
  const answered = new Map(d.roster.map((r) => [r.member_id, r]));
  const bench = active.map((p) => p.id).filter((id) => !sides[id]).sort((a, b) => Number(!!answered.get(b)?.in_squad) - Number(!!answered.get(a)?.in_squad));

  return (
    <Screen
      contentStyle={{ gap: 20 }}
      footer={
        <ActionBar bottom={insets.bottom}>
          {goal ? (
            <AssistPicker
              scorer={goal.scorer_id}
              chosen={goal.assist_id}
              mates={inside.filter((id) => sides[id] === goal.team && id !== goal.scorer_id)}
              onPick={(id) => { set(setAssist(draft, asking!, id)); setAsking(null); }}
            />
          ) : step === 'teams' && !correcting ? (
            <Button testID="to-goals" title="Vai ai gol" disabled={!!problem} onPress={() => setStep('goals')} />
          ) : (
            <Button testID="save-result" title={correcting ? 'Salva le correzioni' : 'Salva e apri le pagelle'} busy={save.busy} disabled={!!problem} onPress={publish} />
          )}
          {problem && <Text v="small" tone="dim" center>{problem}</Text>}
        </ActionBar>
      }>
      <Stack.Screen options={{ title: correcting ? 'Correggi risultato' : 'Risultato' }} />
      <Segmented value={step} onChange={setStep} options={[{ value: 'teams', label: 'Chi ha giocato' }, { value: 'goals', label: 'Gol' }]} />
      {without.length > 0 && inside.length > 0 && (
        <Pressable
          testID="left-out"
          accessibilityRole="button"
          disabled={step === 'teams'}
          onPress={() => setStep('teams')}
          style={({ pressed }) => [styles.notice, { backgroundColor: c.surface }, pressed && { opacity: 0.7 }]}>
          <Icon name="userPlus" size={20} color={c.warm} />
          <View style={{ flex: 1 }}>
            <Text v="strong">{without.length === 1 ? `${name(without[0])} non è in formazione` : `${without.length} confermati non sono in formazione`}</Text>
            <Text v="small" tone="dim">{without.length > 1 ? `${without.map(name).join(', ')}. ` : ''}{step === 'goals' ? 'Tocca per sistemare chi ha giocato.' : without.length === 1 ? 'Se ha giocato, aggiungilo qui sotto.' : 'Aggiungi qui sotto chi ha giocato.'}</Text>
          </View>
        </Pressable>
      )}
      {step === 'teams' ? (
        <LineupEditor lineup={draft.lineup} onChange={(l) => set(withLineup(draft, l))} teams={names} pool={bench} poolTitle={inside.length ? 'Ha giocato anche' : 'Chi ha giocato?'} />
      ) : (
        <Goals draft={draft} set={set} names={names} score={score} setAsking={setAsking} />
      )}
      {step === 'goals' && correcting && m.status === 'closed' && (
        <Text v="small" tone="dim">Le pagelle restano valide. Se togli un giocatore, i voti che ha ricevuto non contano più, ma tornano se lo rimetti. Quelli che ha dato restano: togliendoli si capirebbe a chi li aveva dati.</Text>
      )}
    </Screen>
  );
}

function Goals({ draft, set, names, score, setAsking }: { setAsking: (i: number | null) => void; draft: ResultDraft; set: (d: ResultDraft) => void; names: Record<Side, string>; score: Record<Side, number> }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  // cosa vuol dire il prossimo tocco: un gol, un autogol o un assist senza marcatore
  const [mode, setMode] = useState<'goal' | 'own' | 'assist'>('goal');
  const own = mode === 'own';
  const solo = draft.solo ?? [];
  const sides = sidesOf(draft.lineup);
  const sorted = (ids: string[]) => [...ids].sort((a, b) => name(a).localeCompare(name(b), 'it'));

  const tapped = (id: string) => {
    thud();
    const next = mode === 'assist' ? addSolo(draft, id) : addGoal(draft, id, own);
    set(next);
    setAsking(mode === 'goal' ? next.goals.length - 1 : null);
    setMode('goal');
  };
  const toggle = (m: 'own' | 'assist') => { setMode(mode === m ? 'goal' : m); setAsking(null); };

  const scorers = (ids: string[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 }}>
      {sorted(ids).map((id) => {
        const n = draft.goals.filter((g) => g.scorer_id === id && !g.own_goal).length;
        const helped = soloOf(draft, id);
        return (
          <View key={id} style={{ width: '50%', paddingHorizontal: 4 }}>
            <Pressable
              testID={`goal-${name(id)}`}
              accessibilityRole="button"
              accessibilityLabel={`${own ? 'Autogol' : mode === 'assist' ? 'Assist' : 'Gol'} di ${name(id)}`}
              onPress={() => tapped(id)}
              style={({ pressed }) => [styles.player, { backgroundColor: pressed ? c.raised : c.surface }, own && { borderColor: c.warm }, mode === 'assist' && { borderColor: c.accentInk }]}>
              <Avatar member={member(id)} size={32} />
              <Text v="smallStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1 }}>{name(id)}</Text>
              {n > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="ball" size={15} color={c.accentInk} />{n > 1 && <Text v="smallStrong" tone="accentInk">{n}</Text>}</View>}
              {helped > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="boot" size={15} color={c.dim} />{helped > 1 && <Text v="smallStrong" tone="dim">{helped}</Text>}</View>}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
  const counter = (s: Side, title: string, subtitle: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 10, paddingLeft: 18, paddingRight: 10 }}>
      <View style={{ flex: 1 }}>
        <Text v="strong">{title}</Text>
        <Text v="small" tone="dim">{subtitle}</Text>
      </View>
      <Stepper testID={`unknown-${s}`} label={title} value={draft.unknown[s]} min={soloIn(draft, s)} max={99} onChange={(n) => set(setUnknown(draft, s, n))} />
    </View>
  );
  const { others, rival } = draft.lineup;

  return (
    <View style={{ gap: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14 }}>
        {(['A', 'B'] as const).map((s) => <TeamShirt key={s} testID={`score-${s}`} side={s} goals={score[s]} name={names[s]} width={138} />)}
      </View>
      <View style={{ gap: 10 }}>
        <Text v="label">{own ? 'Chi ha fatto autogol?' : mode === 'assist' ? 'Chi ha fatto l\'assist?' : 'Chi ha segnato?'}</Text>
        {rival && <Text v="small" tone="dim">{names.A}</Text>}
        {scorers(oursOf(draft.lineup))}
        {others.length > 0 && <><Text v="small" tone="dim">{rival ? names.B : withThem(names.B)}</Text>{scorers(others)}</>}
        <Text v="small" tone="dim">{own ? 'Il gol va agli altri.' : mode !== 'assist' ? 'Un tocco per ogni gol.' : `Per un gol senza marcatore, ${rival ? 'quando nessuno ricorda chi ha segnato' : 'anche loro, per chi gioca con gli avversari'}. Se il gol manca, si aggiunge.`}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        <Chip testID="own-goal" label="Autogol" on={own} onPress={() => toggle('own')} />
        <Chip testID="solo-assist" label="Solo assist" on={mode === 'assist'} onPress={() => toggle('assist')} />
      </View>

      {draft.goals.length + solo.length > 0 && (
        <Section title={solo.length ? 'Gol e assist inseriti' : 'Gol inseriti'}>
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
            {solo.map((a, i) => (
              <View key={`assist-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingLeft: 18, paddingRight: 8 }}>
                <TeamDot side={sides[a.member_id] ?? 'A'} />
                <View style={{ flex: 1 }}>
                  <Text v="strong" numberOfLines={1}>Assist di {name(a.member_id)}</Text>
                  <Text v="small" tone="dim" numberOfLines={1}>Gol senza marcatore</Text>
                </View>
                <IconButton testID={`remove-assist-${i}`} icon="trash" label={`Togli l'assist di ${name(a.member_id)}`} color={c.faint} onPress={() => { tick(); set(removeSolo(draft, i)); }} />
              </View>
            ))}
          </Group>
        </Section>
      )}

      <Section title="Senza marcatore">
        <Group>
          {counter('A', rival ? `Gol dei ${names.A}` : 'Nostri, senza autore', rival ? 'Di cui nessuno ricorda l\'autore' : 'Anche gli autogol loro')}
          {counter('B', rival ? `Gol degli ${names.B}` : others.length ? 'Altri gol subiti' : 'Gol subiti', rival ? 'Di cui nessuno ricorda l\'autore' : others.length ? 'Oltre a quelli dei nostri, qui sopra' : names.B)}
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
            style={({ pressed }) => [styles.assist, { backgroundColor: chosen === id ? c.primary : c.raised }, pressed && { opacity: 0.6 }]}>
            <Text v="smallStrong" style={{ color: chosen === id ? c.onPrimary : c.text }}>{name(id)}</Text>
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
  notice: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 16, borderRadius: radius.surface },
  player: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 52, paddingHorizontal: 10, borderRadius: radius.control, borderWidth: 1.5, borderColor: 'transparent' },
  assist: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
