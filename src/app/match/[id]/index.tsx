import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useShareImage } from '@/components/card/ShareCard';
import { GoalList } from '@/components/match/GoalList';
import { Lineups } from '@/components/match/Lineups';
import { MatchPoster, POSTER_H } from '@/components/match/MatchPoster';
import { Pagelle } from '@/components/match/Pagelle';
import { MatchCard, Waiting } from '@/components/match/NextMatch';
import { PeopleList } from '@/components/match/PeopleList';
import { RsvpButtons } from '@/components/match/Rsvp';
import { ShirtScore } from '@/components/match/Score';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { attendance, hasStarted, isOver, payersOf, useMatch, type Attendance } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { canSeeVotes, VOTE_PROMISE, visibilityOf } from '@/domain/permissions';
import { callMessage, voteMessage } from '@/domain/messages';
import { currentLineup, formatLine, perSide, savedLineup } from '@/domain/lineup';
import type { Match } from '@/domain/types';
import { addToCalendar, canAddToCalendar } from '@/lib/calendar';
import { count, fmtDay, fmtFull, fmtTime, joinNames, splitDay, timeAgo, timeLeft } from '@/lib/format';
import { fmtEuro } from '@/lib/money';
import { useNow } from '@/lib/now';
import { shareText } from '@/lib/share';
import { inviteLink } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Button, IconButton } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { canManage, canGovern } = useCurrentLeague();
  const query = useMatch(id);
  const { data } = query;
  if (!data) return <Screen><Loading of={query}><Skeleton height={220} /><Skeleton height={300} /></Loading></Screen>;
  const m = data.match;
  return (
    <Screen refresh>
      <Stack.Screen
        options={{
          title: m.status === 'scheduled' ? 'Convocazione' : fmtFull(m.starts_at),
          headerRight: canManage && m.status !== 'cancelled'
            ? () => <IconButton testID="edit" icon="edit" label="Modifica partita" onPress={() => router.push(`/match/${id}/edit`)} />
            : undefined,
        }}
      />
      {m.status === 'scheduled' && <Scheduled d={data} canManage={canManage} />}
      {m.status === 'cancelled' && <Cancelled m={m} canFix={m.score_a === null ? canManage : canGovern} />}
      {(m.status === 'voting' || m.status === 'closed') && <Played d={data} canManage={canManage} />}
    </Screen>
  );
}

// ---------------------------------------------------------------- da giocare

function Scheduled({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { c } = useTheme();
  const { me, league } = useCurrentLeague();
  const { active, name, skills } = useLeagueData();
  const m = d.match;
  const who = attendance(d.roster, me.id);
  const toast = useToast();
  const now = useNow();
  const over = isOver(m, now);
  const started = hasStarted(m, now);
  const answered = new Set(d.roster.filter((r) => r.response).map((r) => r.member_id));
  const silent = active.filter((p) => !answered.has(p.id)).map((p) => p.id);
  const { lineup, published } = currentLineup(m, who.squad, skills);
  // ci siete quasi tutti: la prossima cosa da fare e' questa
  const ready = !published && who.squad.length >= Math.ceil(perSide(m) * 0.8);

  const share = () => void shareText(callMessage({ league: league.name, match: m, roster: d.roster, lineup: published ? lineup : null, name, link: inviteLink(league.invite_code) }));

  return (
    <>
      <MatchCard
        match={m}
        who={who}
        place={
          <>
            <Text tone="dim">{splitDay(m.starts_at, new Date(now))[1]}, {m.duration_min} minuti{m.series_id ? ', si ripete' : ''}</Text>
            <Text tone="dim">{formatLine(m)}</Text>
            <Pressable accessibilityRole="link" accessibilityLabel={`${m.venue}. Apri nelle mappe`} onPress={() => void openMaps(m)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 4 }, pressed && { opacity: 0.6 }]}>
              <Icon name="pin" size={20} color={c.accentInk} />
              <View style={{ flex: 1 }}>
                <Text v="strong">{m.venue}</Text>
                {m.address && <Text v="small" tone="dim">{m.address}</Text>}
              </View>
            </Pressable>
          </>
        }>
        {over ? (
          <Text v="small" tone="dim" style={{ paddingHorizontal: 8, paddingBottom: 6 }}>La partita è finita, le risposte sono chiuse.</Text>
        ) : (
          <>
            <RsvpButtons matchId={m.id} value={who.mine?.response ?? null} />
            <Waiting who={who} />
          </>
        )}
      </MatchCard>
      {m.notes && <Section card title="Note" gap={6}><Text tone="dim">{m.notes}</Text></Section>}

      {canManage && started && (
        <Button testID="record-result" icon="ball" title="Inserisci il risultato" onPress={() => router.push(`/match/${m.id}/result`)} />
      )}

      <Section card title="Formazione" right={<Num size={23}>{lineup.formation}</Num>}>
        <Lineups match={m} lineup={lineup} maybe={who.maybe.length}>
          {!published && <Text v="small" tone="dim">{who.squad.length ? 'Ognuno nel suo ruolo, in attesa della formazione vera.' : 'Chi conferma compare qui, nel suo ruolo.'}</Text>}
        </Lineups>
        {canManage && who.squad.length > 0 && <Button testID="open-teams" kind={ready && !started ? 'primary' : 'secondary'} icon="edit" title={published ? 'Cambia la formazione' : 'Sistema la formazione'} onPress={() => router.push(`/match/${m.id}/teams`)} />}
      </Section>

      <Section card title="Chi c'è">
        <View style={{ gap: 20 }}>
          <PeopleList title="Confermati" ids={who.squad.map((r) => r.member_id)} />
          <PeopleList title="In attesa di un posto" ids={who.waiting.map((r) => r.member_id)} />
          <PeopleList title="Forse" ids={who.maybe.map((r) => r.member_id)} />
          <PeopleList title="Non hanno risposto" ids={silent} dim />
          <PeopleList title="Non ci sono" ids={who.out.map((r) => r.member_id)} dim />
        </View>
        {canManage && !started && <CallSubstitutes m={m} who={who} silent={silent} />}
      </Section>

      <Group>
        {canManage && <Row testID="open-roster" icon="users" title="Rispondi per qualcuno" subtitle="Anche per gli ospiti senza account" onPress={() => router.push(`/match/${m.id}/roster`)} />}
        <FeeRow d={d} canManage={canManage} />
        {canAddToCalendar && !started && <Row testID="add-calendar" icon="calendarPlus" title="Aggiungi al calendario" chevron={false} onPress={() => void addToCalendar(m, league.name).catch((e: Error) => toast(e.message, 'error'))} />}
        <Row testID="share-match" icon="share" title={published ? 'Manda la formazione nel gruppo' : 'Manda la convocazione nel gruppo'} onPress={share} chevron={false} />
      </Group>
    </>
  );
}

/** Manca qualcuno e la partita si avvicina: un tocco avvisa chi e' in forse o tace. Il server ne accetta uno ogni sei ore. */
function CallSubstitutes({ m, who, silent }: { m: Match; who: Attendance; silent: string[] }) {
  const { league, me } = useCurrentLeague();
  const { member } = useLeagueData();
  const toast = useToast();
  const now = useNow();
  const call = useAction(() => api.callSubstitutes(m.id), {
    leagueId: league.id,
    onSuccess: (n) => toast(`Avviso mandato a ${count(n, 'persona', 'persone')}`),
    onError: (e) => toast(e.message, 'error'),
  });
  const need = perSide(m) - who.squad.length;
  const soon = new Date(m.starts_at).getTime() - now < 48 * 3_600_000;
  // appena creata la partita la convocazione e' gia' arrivata a tutti: si insiste solo quando serve davvero
  if (need <= 0 || !(soon || who.squad.length >= perSide(m) / 2)) return null;
  const called = m.called_at && now - new Date(m.called_at).getTime() < 6 * 3_600_000 ? m.called_at : null;
  if (called) return <Text testID="called" v="small" tone="dim">Avviso mandato {timeAgo(called, now)} a chi non ha ancora detto di sì o di no.</Text>;
  const reachable = [...who.maybe.map((r) => r.member_id), ...silent].filter((id) => id !== me.id && !member(id)?.is_guest);
  if (!reachable.length) return null;
  return <Button testID="call-substitutes" kind="secondary" icon="bell" title={need === 1 ? 'Cerca un sostituto' : `Cerca ${need} giocatori`} busy={call.busy} onPress={() => call.run()} />;
}

function openMaps(m: Match) {
  const q = encodeURIComponent([m.venue, m.address].filter(Boolean).join(', '));
  const web = `https://www.google.com/maps/search/?api=1&query=${q}`;
  const url = Platform.select({ ios: `maps:?q=${q}`, android: `geo:0,0?q=${q}`, default: web })!;
  return Linking.openURL(url).catch(() => Linking.openURL(web));
}

/** La quota: a chi organizza dice quanti hanno pagato, agli altri se tocca a loro. */
function FeeRow({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { me } = useCurrentLeague();
  const fee = d.match.fee_cents;
  const payers = payersOf(d);
  const mine = payers.find((r) => r.member_id === me.id);
  const paid = payers.filter((r) => r.paid_at).length;
  if (!fee) return canManage ? <Row testID="go-fee" icon="wallet" title="Aggiungi la quota" subtitle="Segni chi ha pagato e l'app fa i conti" onPress={() => router.push(`/match/${d.match.id}/money`)} /> : null;
  return (
    <Row
      testID="go-fee"
      icon="wallet"
      title={`Quota ${fmtEuro(fee)}`}
      subtitle={!payers.length ? undefined : !paid ? 'Non ha ancora pagato nessuno' : mine ? `${mine.paid_at ? 'Hai pagato' : 'Devi ancora pagare'}, pagata da ${paid} su ${payers.length}` : `Pagata da ${paid} su ${payers.length}`}
      onPress={() => router.push(`/match/${d.match.id}/money`)}
    />
  );
}

// ---------------------------------------------------------------- annullata

function Cancelled({ m, canFix }: { m: Match; canFix: boolean }) {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const restore = useAction(() => api.restoreMatch(m.id), { leagueId: league.id, onSuccess: () => toast('Partita ripristinata'), onError: (e) => toast(e.message, 'error') });
  const remove = useAction(() => api.deleteMatch(m.id, false), { leagueId: league.id, onSuccess: () => { toast('Partita eliminata'); router.dismissTo('/matches'); }, onError: (e) => toast(e.message, 'error') });
  return (
    <>
      <Empty icon="close" title={`Non si gioca ${fmtDay(m.starts_at).toLowerCase()}`} body={m.cancel_reason || 'Partita annullata senza un motivo scritto.'} />
      {canFix && <Button testID="restore" kind="secondary" title="Ripristina la partita" busy={restore.busy} onPress={() => restore.run()} />}
      {canFix && <Button testID="delete-match" kind="remove" title="Elimina la partita" busy={remove.busy} onPress={() => confirm('Eliminare la partita?', 'Sparisce dal calendario e non si può tornare indietro.', 'Elimina', () => remove.run())} />}
    </>
  );
}

// ---------------------------------------------------------------- giocata

function Played({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { c } = useTheme();
  const { me, league, isAdmin, canGovern } = useCurrentLeague();
  const { name, skills } = useLeagueData();
  const { width } = useWindowDimensions();
  const now = useNow();
  const m = d.match;
  const voting = m.status === 'voting';
  const voters = d.voting.filter((v) => v.can_vote);
  const done = voters.filter((v) => v.done);
  const toVote = voters.filter((v) => !v.done).map((v) => v.member_id).sort((a, b) => name(a).localeCompare(name(b), 'it'));
  const mustVote = d.voting.filter((v) => v.i_must_vote).length;
  const iVoted = d.voting.find((v) => v.member_id === me.id)?.done;
  const lineup = savedLineup(m, d.roster.filter((r) => r.played), skills);
  const iPlayed = d.roster.some((r) => r.member_id === me.id && r.played);
  const poster = useShareImage(<MatchPoster d={d} lineup={lineup} />, { caption: `${fmtDay(m.starts_at)}, ${m.venue}`, title: 'Condividi la locandina', height: POSTER_H });
  // una volta fatta la propria parte resta da ricordarlo agli altri
  const nudge = voting && !mustVote && toVote.length > 0;

  return (
    <>
      <View style={{ gap: 14 }}>
        <ShirtScore match={m} width={Math.min(168, (width - 52) / 2)} />
        <Text v="small" tone="dim" center>{m.venue}, {fmtTime(m.starts_at)}</Text>
      </View>

      {voting && (
        <Ticket>
          <View style={{ gap: 14 }}>
            <View style={{ gap: 4 }}>
              <Text v="heading">{mustVote ? 'Tocca a te' : iVoted ? 'Voti inviati' : 'Si vota'}</Text>
              <Text tone="dim">
                {mustVote
                  ? `Dai un voto a ${count(mustVote, 'compagno', 'compagni')}. ${VOTE_PROMISE[visibilityOf(m)]}`
                  : iVoted
                    ? 'Le medie restano nascoste finché non hanno votato tutti.'
                    : 'Votano solo quelli che hanno giocato.'}
              </Text>
            </View>
            <View style={{ gap: 7 }}>
              <View accessible accessibilityLabel={`Hanno votato ${done.length} su ${voters.length}`} style={{ flexDirection: 'row', gap: 4 }}>
                {voters.map((v, i) => <View key={v.member_id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < done.length ? c.accentInk : c.raised }} />)}
              </View>
              <Text v="small" tone="dim">Hanno votato {done.length} su {voters.length}. Si chiude fra {timeLeft(m.voting_closes_at!, now)}.</Text>
              {toVote.length > 0 && <Text v="small" tone="dim">{toVote.length === 1 ? 'Manca' : 'Mancano'} {joinNames([...toVote.filter((x) => x !== me.id).map(name), ...(toVote.includes(me.id) ? ['tu'] : [])])}.</Text>}
            </View>
            {mustVote > 0 && <Button testID="go-vote" title="Fai le pagelle" onPress={() => router.push(`/match/${m.id}/vote`)} />}
            {nudge && <Button testID="share-reminder" kind="secondary" icon="share" title="Ricordalo nel gruppo" onPress={() => void shareText(voteMessage({ league: league.name, match: m, toVote, name }))} />}
          </View>
        </Ticket>
      )}

      {!voting && (
        <Section title="Pagelle" right={iPlayed && <Button small kind="plain" title="Rivedi la tua" onPress={() => router.push(`/match/${m.id}/reveal`)} style={{ paddingHorizontal: 0 }} />}>
          <Pagelle match={m} ratings={d.ratings} roster={d.roster} />
          {canSeeVotes(m, isAdmin) && (
            <Group>
              <Row testID="open-votes" icon="eye" title="Chi ha dato quale voto" subtitle={visibilityOf(m) === 'everyone' ? 'Voti palesi' : 'Lo vedono solo gli admin'} onPress={() => router.push(`/match/${m.id}/votes`)} />
            </Group>
          )}
        </Section>
      )}

      {((m.score_a ?? 0) > 0 || d.goals.length > 0) && (
        <Section card title="Gol">
          <GoalList goals={d.goals} match={m} />
        </Section>
      )}
      <Section card title="Formazione" right={<Num size={23}>{lineup.formation}</Num>}>
        <Lineups match={m} lineup={lineup} />
      </Section>
      <Group>
        <Row testID="share-poster" icon="share" title="Manda la locandina nel gruppo" chevron={false} onPress={poster.share} />
        <FeeRow d={d} canManage={canManage} />
        {canManage && <Row testID="correct-result" icon="edit" title="Correggi risultato o formazione" onPress={() => router.push(`/match/${m.id}/result`)} />}
        {(voting ? canManage : canGovern) && <Row testID="manage-voting" icon="scale" title={voting ? 'Gestisci la votazione' : 'Riapri la votazione'} onPress={() => router.push(`/match/${m.id}/voting`)} />}
      </Group>
      {poster.frame}
    </>
  );
}
