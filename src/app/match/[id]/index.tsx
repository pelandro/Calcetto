import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, Share, View } from 'react-native';
import { attendanceLine } from '@/components/match/attendance';
import { GoalList } from '@/components/match/GoalList';
import { Lineups } from '@/components/match/Lineups';
import { Pagelle } from '@/components/match/Pagelle';
import { PeopleList } from '@/components/match/PeopleList';
import { RsvpButtons } from '@/components/match/Rsvp';
import { Score } from '@/components/match/Score';
import { Slots } from '@/components/match/Slots';
import { When } from '@/components/match/When';
import { Glass, onPitch, PitchHero } from '@/components/PitchHero';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { attendance, hasStarted, isOver, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import type { Match } from '@/domain/types';
import { count, fmtDay, fmtFull, fmtTime, joinNames, timeLeft } from '@/lib/format';
import { inviteLink } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { Empty, LoadError, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { canManage, isAdmin } = useCurrentLeague();
  const { data, isError, refetch } = useMatch(id);
  if (!data) return <Screen>{isError ? <LoadError onRetry={() => void refetch()} /> : <><Skeleton height={220} /><Skeleton height={300} /></>}</Screen>;
  const m = data.match;
  const editable = m.status === 'scheduled' ? canManage : m.status !== 'cancelled' && canManage;
  return (
    <Screen refresh>
      <Stack.Screen
        options={{
          title: m.status === 'scheduled' ? 'Convocazione' : fmtFull(m.starts_at),
          headerRight: editable
            ? () => <IconButton testID="edit" icon="edit" label={m.status === 'scheduled' ? 'Modifica partita' : 'Correggi risultato'} onPress={() => router.push(m.status === 'scheduled' ? `/match/${id}/edit` : `/match/${id}/result`)} />
            : undefined,
        }}
      />
      {m.status === 'scheduled' && <Scheduled d={data} canManage={canManage} />}
      {m.status === 'cancelled' && <Cancelled m={m} canRestore={m.score_a === null ? canManage : isAdmin} />}
      {(m.status === 'voting' || m.status === 'closed') && <Played d={data} canManage={canManage} />}
    </Screen>
  );
}

// ---------------------------------------------------------------- da giocare

function Scheduled({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { c } = useTheme();
  const { me, league } = useCurrentLeague();
  const { active, name } = useLeagueData();
  const m = d.match;
  const who = attendance(d.roster, me.id);
  const [now] = useState(() => Date.now());
  const over = isOver(m, now);
  const started = hasStarted(m, now);
  const answered = new Set(d.roster.filter((r) => r.response).map((r) => r.member_id));
  const silent = active.filter((p) => !answered.has(p.id)).map((p) => p.id);
  const teams = d.roster.some((r) => r.team);
  const unplaced = who.squad.filter((r) => !r.team);

  const share = () => {
    const missing = m.max_players - who.squad.length;
    const text = [
      `${league.name}: si gioca ${fmtDay(m.starts_at).toLowerCase()} alle ${fmtTime(m.starts_at)}, ${m.venue}.`,
      missing > 0 ? `Siamo in ${who.squad.length} su ${m.max_players}, ${missing === 1 ? 'manca 1' : `mancano ${missing}`}.` : `Siamo al completo: ${who.squad.map((r) => name(r.member_id)).join(', ')}.`,
      `Rispondi su Terzo Tempo: ${inviteLink(league.invite_code)}`,
    ].join('\n');
    if (Platform.OS === 'web') void navigator.clipboard?.writeText(text);
    else void Share.share({ message: text });
  };

  return (
    <>
      <PitchHero minHeight={430}>
          <View style={{ gap: 6, paddingLeft: 10, paddingTop: 8 }}>
            <When iso={m.starts_at} color={onPitch.text} />
            <Text v="small" style={{ color: onPitch.dim }}>{fmtDay(m.starts_at)}{'\n'}{m.duration_min} minuti{m.series_id ? ', si ripete' : ''}</Text>
          </View>
          <Glass>
          <Pressable accessibilityRole="link" accessibilityLabel={`${m.venue}. Apri nelle mappe`} onPress={() => void openMaps(m)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed && { opacity: 0.6 }]}>
            <Icon name="pin" size={20} color={c.accent} />
            <View style={{ flex: 1 }}>
              <Text v="strong" style={{ color: onPitch.text }}>{m.venue}</Text>
              {m.address && <Text v="small" style={{ color: onPitch.dim }}>{m.address}</Text>}
            </View>
          </Pressable>
          {over ? (
            <Text v="small" style={{ color: onPitch.dim }}>La partita è finita, le risposte sono chiuse.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              <RsvpButtons matchId={m.id} value={who.mine?.response ?? null} onImage />
              {who.mine?.waitlisted && <Text v="small" style={{ color: onPitch.dim }}>Sei in lista d&apos;attesa. Se si libera un posto entri da solo e ti avvisiamo.</Text>}
            </View>
          )}
          </Glass>
      </PitchHero>
      {m.notes && <Section card title="Note" gap={6}><Text tone="dim">{m.notes}</Text></Section>}

      {canManage && started && (
        <Button testID="record-result" icon="ball" title="Inserisci il risultato" onPress={() => router.push(`/match/${m.id}/result`)} />
      )}

      {teams && (
        <Section title="Squadre">
          <Lineups match={m} roster={d.roster} />
          {unplaced.length > 0 && <Text v="small" tone="dim">Ancora senza squadra: {unplaced.map((r) => name(r.member_id)).join(', ')}.</Text>}
        </Section>
      )}

      <Section card title="Chi c'è">
        <View style={{ gap: 8 }}>
          <Slots going={who.squad.length} maybe={who.maybe.length} max={m.max_players} />
          <Text v="small" tone="dim">{attendanceLine(who, m.max_players)}</Text>
        </View>
        <View style={{ gap: 20, marginTop: 6 }}>
          <PeopleList title="Confermati" ids={who.squad.map((r) => r.member_id)} />
          <PeopleList title="In attesa di un posto" ids={who.waiting.map((r) => r.member_id)} />
          <PeopleList title="Forse" ids={who.maybe.map((r) => r.member_id)} />
          <PeopleList title="Non hanno risposto" ids={silent} dim />
          <PeopleList title="Non ci sono" ids={who.out.map((r) => r.member_id)} dim />
        </View>
      </Section>

      <Group>
        {canManage && <Row testID="open-teams" icon="swap" title={teams ? 'Cambia le squadre' : 'Fai le squadre'} subtitle={who.squad.length < 2 ? 'Servono almeno due confermati' : undefined} onPress={who.squad.length < 2 ? undefined : () => router.push(`/match/${m.id}/teams`)} />}
        {canManage && <Row testID="open-roster" icon="users" title="Rispondi per qualcuno" subtitle="Anche per gli ospiti senza account" onPress={() => router.push(`/match/${m.id}/roster`)} />}
        <Row icon="share" title="Condividi nel gruppo" onPress={share} chevron={false} />
      </Group>
    </>
  );
}

function openMaps(m: Match) {
  const q = encodeURIComponent([m.venue, m.address].filter(Boolean).join(', '));
  const web = `https://www.google.com/maps/search/?api=1&query=${q}`;
  const url = Platform.select({ ios: `maps:?q=${q}`, android: `geo:0,0?q=${q}`, default: web })!;
  return Linking.openURL(url).catch(() => Linking.openURL(web));
}

// ---------------------------------------------------------------- annullata

function Cancelled({ m, canRestore }: { m: Match; canRestore: boolean }) {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const restore = useAction(() => api.restoreMatch(m.id), { leagueId: league.id, onSuccess: () => toast('Partita ripristinata'), onError: (e) => toast(e.message, 'error') });
  return (
    <>
      <Empty icon="close" title={`Non si gioca ${fmtDay(m.starts_at).toLowerCase()}`} body={m.cancel_reason || 'Partita annullata senza un motivo scritto.'} />
      {canRestore && <Button testID="restore" kind="secondary" title="Ripristina la partita" busy={restore.busy} onPress={() => restore.run()} />}
    </>
  );
}

// ---------------------------------------------------------------- giocata

function Played({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { c } = useTheme();
  const { me } = useCurrentLeague();
  const { name } = useLeagueData();
  const m = d.match;
  const voting = m.status === 'voting';
  const voters = d.voting.filter((v) => v.can_vote);
  const done = voters.filter((v) => v.done);
  const mustVote = d.voting.filter((v) => v.i_must_vote).length;
  const iVoted = d.voting.find((v) => v.member_id === me.id)?.done;
  const iPlayed = d.roster.some((r) => r.member_id === me.id && r.played);

  return (
    <>
      <View style={{ gap: 6 }}>
        <Score match={m} big />
        <Text v="small" tone="dim" center>{m.venue}, {fmtTime(m.starts_at)}</Text>
      </View>

      {voting && (
        <Ticket>
          <View style={{ gap: 14 }}>
            <View style={{ gap: 4 }}>
              <Text v="heading">{mustVote ? 'Tocca a te' : iVoted ? 'Voti inviati' : 'Si vota'}</Text>
              <Text tone="dim">
                {mustVote
                  ? `Dai un voto a ${count(mustVote, 'compagno', 'compagni')}. Nessuno saprà cosa hai scritto.`
                  : iVoted
                    ? 'Le medie restano nascoste finché non hanno votato tutti.'
                    : 'Votano solo quelli che hanno giocato.'}
              </Text>
            </View>
            <View style={{ gap: 7 }}>
              <View accessible accessibilityLabel={`Hanno votato ${done.length} su ${voters.length}`} style={{ flexDirection: 'row', gap: 4 }}>
                {voters.map((v, i) => <View key={v.member_id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < done.length ? c.accentInk : c.raised }} />)}
              </View>
              <Text v="small" tone="dim">Hanno votato {done.length} su {voters.length}. Si chiude fra {timeLeft(m.voting_closes_at!)}.</Text>
              {done.length < voters.length && <Text v="small" tone="dim">{voters.length - done.length === 1 ? 'Manca' : 'Mancano'} {joinNames(voters.filter((v) => !v.done).sort((x) => (x.member_id === me.id ? 1 : -1)).map((v) => (v.member_id === me.id ? 'tu' : name(v.member_id))))}.</Text>}
            </View>
            {mustVote > 0 && <Button testID="go-vote" title="Fai le pagelle" onPress={() => router.push(`/match/${m.id}/vote`)} />}
          </View>
        </Ticket>
      )}

      {!voting && (
        <Section title="Pagelle" right={iPlayed && <Button small kind="plain" title="Rivedi la tua" onPress={() => router.push(`/match/${m.id}/reveal`)} style={{ paddingHorizontal: 0 }} />}>
          <Pagelle match={m} ratings={d.ratings} roster={d.roster} />
        </Section>
      )}

      {(m.score_a ?? 0) + (m.score_b ?? 0) > 0 && (
        <Section card title="Gol">
          <GoalList goals={d.goals} match={m} />
        </Section>
      )}
      <Section title="Formazioni">
        <Lineups match={m} roster={d.roster.filter((r) => r.played)} />
      </Section>
      {canManage && (
        <Group>
          <Row testID="correct-result" icon="edit" title="Correggi risultato o formazioni" onPress={() => router.push(`/match/${m.id}/result`)} />
          <Row testID="manage-voting" icon="scale" title="Gestisci la votazione" onPress={() => router.push(`/match/${m.id}/voting`)} />
        </Group>
      )}
    </>
  );
}
