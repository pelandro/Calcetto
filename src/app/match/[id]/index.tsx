import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShareImage } from '@/components/card/ShareCard';
import { GoalList } from '@/components/match/GoalList';
import { Lineups } from '@/components/match/Lineups';
import { MatchPoster, POSTER_H } from '@/components/match/MatchPoster';
import { Pagelle } from '@/components/match/Pagelle';
import { Answer, MatchCard } from '@/components/match/NextMatch';
import { PeopleList } from '@/components/match/PeopleList';
import { ShirtScore } from '@/components/match/Score';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { attendance, hasStarted, isExpiredPoll, isOver, isPolling, payersOf, useMatch, type Attendance } from '@/data/hooks';
import { gamesQuery, type MatchDetail } from '@/data/queries';
import { canSeeVotes, VOTE_PROMISE, visibilityOf } from '@/domain/permissions';
import { callMessage, voteMessage } from '@/domain/messages';
import { currentLineup, formatLine, needed, OPPONENT, savedLineup } from '@/domain/lineup';
import { balanceLine, recordAgainst } from '@/domain/opponents';
import { matchStory } from '@/domain/story';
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
import { ActionBar, Button, IconButton } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function MatchScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { canManage, canGovern } = useCurrentLeague();
  const query = useMatch(id);
  const { data } = query;
  if (!data) return <Screen loading><Loading of={query}><Skeleton height={220} /><Skeleton height={300} /></Loading></Screen>;
  const m = data.match;
  const header = (
    <Stack.Screen
      options={{
        title: m.status === 'scheduled' ? 'Convocazione' : fmtFull(m.starts_at),
        headerRight: canManage && m.status !== 'cancelled'
          ? () => <IconButton testID="edit" icon="edit" label="Modifica partita" onPress={() => router.push(`/match/${id}/edit`)} />
          : undefined,
      }}
    />
  );
  if (m.status === 'scheduled') return <Scheduled d={data} canManage={canManage} fresh={!!fresh} header={header} />;
  return (
    <Screen refresh>
      {header}
      {m.status === 'cancelled' && <Cancelled m={m} canFix={m.score_a === null ? canManage : canGovern} />}
      {(m.status === 'voting' || m.status === 'closed') && <Played d={data} canManage={canManage} />}
    </Screen>
  );
}

// ---------------------------------------------------------------- da giocare

/** La cosa da fare adesso, secondo il momento: e' l'unico pulsante pieno della pagina. */
type Step = 'result' | 'date' | 'teams' | 'send';

function Scheduled({ d, canManage, fresh, header }: { d: MatchDetail; canManage: boolean; fresh: boolean; header: ReactNode }) {
  const { c } = useTheme();
  const { me, league } = useCurrentLeague();
  const { active, name, skills, matches } = useLeagueData();
  const m = d.match;
  const who = attendance(d.roster, me.id);
  const toast = useToast();
  const now = useNow();
  const insets = useSafeAreaInsets();
  const polling = isPolling(m);
  const expired = isExpiredPoll(m, now);
  const over = isOver(m, now);
  const started = hasStarted(m, now);
  const answered = new Set(d.roster.filter((r) => r.response).map((r) => r.member_id));
  const silent = active.filter((p) => !answered.has(p.id)).map((p) => p.id);
  const { lineup, published } = currentLineup(m, who.squad, skills);
  // ci siete quasi tutti: si possono fare le squadre
  const ready = !published && who.squad.length >= Math.ceil(needed(m) * 0.8);
  const step: Step | null = started ? (canManage ? 'result' : null)
    : !canManage ? null
    : polling ? (expired || (d.dates?.length ?? 0) > 1 ? 'date' : 'send')
    : ready ? 'teams' : 'send';
  const record = !m.internal && m.team_b_name !== OPPONENT ? recordAgainst(matches, m.team_b_name) : undefined;
  const brought = Object.fromEntries(d.roster.flatMap((r) => (r.brought_by ? [[r.member_id, r.brought_by === me.id ? 'Lo porti tu' : `Lo porta ${name(r.brought_by)}`]] : [])));

  const share = () => void shareText(callMessage({ league: league.name, match: m, roster: d.roster, lineup: published ? lineup : null, name, link: inviteLink(league.invite_code, m.id), payLink: league.pay_link }));
  const sendTitle = polling ? 'Manda il sondaggio nel gruppo' : published ? 'Manda la formazione nel gruppo' : 'Manda la convocazione nel gruppo';
  const teamsTitle = m.internal ? (published ? 'Cambia le squadre' : 'Fai le squadre') : published ? 'Cambia la formazione' : 'Sistema la formazione';

  // il pulsante del momento sta in fondo, sempre a portata di pollice
  const action = step && !(fresh && step === 'send') && (
    step === 'result' ? <Button testID="record-result" icon="ball" title="Inserisci il risultato" onPress={() => router.push(`/match/${m.id}/result`)} />
    : step === 'date' ? <Button testID="choose-date" icon="calendarPlus" title="Scegli la data" onPress={() => router.push(`/match/${m.id}/dates`)} />
    : step === 'teams' ? <Button testID="open-teams" icon="users" title={teamsTitle} onPress={() => router.push(`/match/${m.id}/teams`)} />
    : <Button testID="share-match" icon="share" title={sendTitle} onPress={share} />
  );

  return (
    <Screen refresh footer={action ? <ActionBar bottom={insets.bottom}>{action}</ActionBar> : undefined}>
      {header}
      {fresh && !started && (
        <Ticket>
          <View style={{ gap: 14 }}>
            <View style={{ gap: 4 }}>
              <Text v="heading">{polling ? 'Sondaggio partito' : 'Convocazione creata'}</Text>
              <Text tone="dim">Chi ha le notifiche attive è già avvisato. Mandala anche nel gruppo, così la vedono tutti.</Text>
            </View>
            <Button testID="share-fresh" icon="share" title={sendTitle} onPress={share} />
          </View>
        </Ticket>
      )}
      <MatchCard
        match={m}
        who={who}
        place={
          <>
            {!polling && <Text tone="dim">{splitDay(m.starts_at, new Date(now))[1]}, {m.duration_min} minuti{m.series_id ? ', si ripete' : ''}</Text>}
            <Text tone="dim">{formatLine(m)}</Text>
            {record && <Text testID="rival-record" v="smallStrong" tone="accentInk">In totale: {balanceLine(record)}</Text>}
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
          <Text v="small" tone="dim" style={{ paddingHorizontal: 8, paddingBottom: 6 }}>
            {canManage ? 'La partita è finita, le risposte sono chiuse.' : 'La partita è finita: manca il risultato. Appena chi organizza lo inserisce partono le pagelle.'}
          </Text>
        ) : (
          <Answer match={m} who={who} />
        )}
      </MatchCard>

      {m.notes && <Section card title="Note" gap={6}><Text tone="dim">{m.notes}</Text></Section>}

      {polling ? <Poll d={d} /> : (
        <>
          <Section card title="Chi c'è">
            <View style={{ gap: 20 }}>
              <PeopleList title="Confermati" ids={who.squad.map((r) => r.member_id)} notes={brought} />
              <PeopleList title="In attesa di un posto" ids={who.waiting.map((r) => r.member_id)} notes={brought} />
              <PeopleList title="Forse" ids={who.maybe.map((r) => r.member_id)} />
              <PeopleList title="Non hanno risposto" ids={silent} dim />
              <PeopleList title="Non ci sono" ids={who.out.map((r) => r.member_id)} dim />
            </View>
            {!started && <Button testID="bring-friend" kind="secondary" icon="userPlus" title="Porto un amico" onPress={() => router.push(`/match/${m.id}/friend`)} />}
            {canManage && !started && <CallSubstitutes m={m} who={who} silent={silent} />}
          </Section>

          <Section card title={m.internal ? 'Squadre' : 'Formazione'} right={m.internal ? undefined : <Num size={23}>{lineup.formation}</Num>}>
            {m.internal && !published ? (
              <Text testID="no-teams" v="small" tone="dim">Le squadre non sono ancora fatte: compaiono qui quando qualcuno le pubblica.</Text>
            ) : (
              <Lineups match={m} lineup={lineup} maybe={who.maybe.length}>
                {!published && <Text v="small" tone="dim">{who.squad.length ? 'Ognuno nel suo ruolo, in attesa della formazione vera.' : 'Chi conferma compare qui, nel suo ruolo.'}</Text>}
              </Lineups>
            )}
            {canManage && step !== 'teams' && who.squad.length > 0 && <Button testID="open-teams" kind="secondary" icon="edit" title={teamsTitle} onPress={() => router.push(`/match/${m.id}/teams`)} />}
          </Section>
        </>
      )}

      <Group>
        {canManage && !polling && <Row testID="open-roster" icon="users" title="Rispondi per qualcuno" subtitle="Anche per gli ospiti senza account" onPress={() => router.push(`/match/${m.id}/roster`)} />}
        <PayRow d={d} />
        <FeeRow d={d} canManage={canManage} />
        {canAddToCalendar && !started && !polling && <Row testID="add-calendar" icon="calendarPlus" title="Aggiungi al calendario" chevron={false} onPress={() => void addToCalendar(m, league.name).catch((e: Error) => toast(e.message, 'error'))} />}
        {!started && step !== 'send' && !fresh && <Row testID="share-match" icon="share" title={sendTitle} onPress={share} chevron={false} />}
      </Group>
    </Screen>
  );
}

/** Sondaggio sulla data: chi puo' quando. */
function Poll({ d }: { d: MatchDetail }) {
  const { name } = useLeagueData();
  const now = useNow();
  const m = d.match;
  return (
    <Section card title="Chi può quando">
      <View style={{ gap: 14 }}>
        {m.date_options!.map((date) => {
          const who = (d.dates ?? []).filter((v) => v.picks.some((x) => new Date(x).getTime() === new Date(date).getTime())).map((v) => name(v.member_id));
          const past = new Date(date).getTime() <= now;
          return (
            <View key={date} style={{ gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text v="strong" tone={past ? 'dim' : 'text'} style={{ flex: 1 }}>{fmtDay(date)} alle {fmtTime(date)}{past ? ', passata' : ''}</Text>
                <Num size={23}>{who.length}</Num>
              </View>
              <Text v="small" tone="dim">{who.length ? joinNames(who.sort((a, b) => a.localeCompare(b, 'it'))) : 'Ancora nessuno'}</Text>
            </View>
          );
        })}
      </View>
    </Section>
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
  const need = needed(m) - who.squad.length;
  const soon = new Date(m.starts_at).getTime() - now < 48 * 3_600_000;
  // appena creata la partita la convocazione e' gia' arrivata a tutti: si insiste solo quando serve davvero
  if (need <= 0 || !(soon || who.squad.length >= needed(m) / 2)) return null;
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

/** Se devi ancora pagare e la lega ha un link di pagamento, si paga da qui. */
function PayRow({ d }: { d: MatchDetail }) {
  const { me, league } = useCurrentLeague();
  const toast = useToast();
  const fee = d.match.fee_cents;
  const mine = payersOf(d).find((r) => r.member_id === me.id);
  if (!fee || !mine || mine.paid_at || !league.pay_link) return null;
  return <Row testID="pay-fee" icon="wallet" title={`Paga la tua quota, ${fmtEuro(fee)}`} subtitle="Poi chi organizza segna che hai pagato" chevron={false} onPress={() => void Linking.openURL(league.pay_link!).catch(() => toast('Non riesco ad aprire il link di pagamento', 'error'))} />;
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
  const done = voters.filter((v) => v.done && !v.skipped);
  const skipped = voters.filter((v) => v.skipped).length;
  const toVote = voters.filter((v) => !v.done).map((v) => v.member_id).sort((a, b) => name(a).localeCompare(name(b), 'it'));
  const mustVote = d.voting.filter((v) => v.i_must_vote).length;
  const mine = d.voting.find((v) => v.member_id === me.id);
  const iSkipped = !!mine?.skipped;
  const iVoted = mine?.done && !iSkipped;
  const toast = useToast();
  const skip = useAction((on: boolean) => api.skipVote(m.id, on), {
    leagueId: league.id,
    onSuccess: (_r, [on]) => toast(on ? 'Va bene, stavolta passi' : 'Ora puoi votare'),
    onError: (e) => toast(e.message, 'error'),
  });
  const games = useQuery(gamesQuery(league.id)).data;
  const story = matchStory(games ?? [], m.id, name);
  // con l'ora fissa le pagelle non escono con l'ultima scheda
  const revealAt = league.reveal_hour != null ? fmtTime(m.voting_closes_at ?? m.starts_at) : null;
  const lineup = savedLineup(m, d.roster.filter((r) => r.played), skills);
  const iPlayed = d.roster.some((r) => r.member_id === me.id && r.played);
  const poster = useShareImage(<MatchPoster d={d} lineup={lineup} story={story} />, { caption: `${fmtDay(m.starts_at)}, ${m.venue}`, title: 'Condividi la locandina', height: POSTER_H });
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
              <Text v="heading">{mustVote ? 'Tocca a te' : iSkipped ? 'Stavolta non voti' : iVoted ? 'Voti inviati' : 'Si vota'}</Text>
              <Text tone="dim">
                {mustVote
                  ? `Dai un voto a ${count(mustVote, 'compagno', 'compagni')}. ${VOTE_PROMISE[visibilityOf(m)]}`
                  : revealAt
                    ? `${toVote.length ? '' : 'Hanno finito tutti. '}Le pagelle escono alle ${revealAt}.`
                    : iVoted || iSkipped
                      ? 'Le medie restano nascoste finché non hanno finito tutti.'
                      : 'Votano solo quelli che hanno giocato.'}
              </Text>
            </View>
            <View style={{ gap: 7 }}>
              <View accessible accessibilityLabel={`Hanno votato ${done.length} su ${voters.length}`} style={{ flexDirection: 'row', gap: 4 }}>
                {voters.map((v, i) => <View key={v.member_id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < done.length ? c.accentInk : i < done.length + skipped ? c.faint : c.raised }} />)}
              </View>
              <Text testID="voted-count" v="small" tone="dim">Hanno votato {done.length} su {voters.length}{skipped ? `, ${count(skipped, 'passa', 'passano')}` : ''}. Si chiude fra {timeLeft(m.voting_closes_at!, now)}.</Text>
              {toVote.length > 0 && <Text v="small" tone="dim">{toVote.length === 1 ? 'Manca' : 'Mancano'} {joinNames([...toVote.filter((x) => x !== me.id).map(name), ...(toVote.includes(me.id) ? ['tu'] : [])])}.</Text>}
            </View>
            {mustVote > 0 && <Button testID="go-vote" title="Fai le pagelle" onPress={() => router.push(`/match/${m.id}/vote`)} />}
            {mustVote > 0 && !iVoted && <Button testID="skip-vote" small kind="plain" title="Stavolta non voto" busy={skip.busy} onPress={() => skip.run(true)} />}
            {iSkipped && <Button testID="unskip-vote" small kind="plain" title="Ci ripenso, voto" busy={skip.busy} onPress={() => skip.run(false)} />}
            {!mustVote && iVoted && <Button testID="edit-votes" small kind="plain" title="Cambia i miei voti" onPress={() => router.push(`/match/${m.id}/vote`)} />}
            {nudge && <Button testID="share-reminder" kind="secondary" icon="share" title="Ricordalo nel gruppo" onPress={() => void shareText(voteMessage({ league: league.name, match: m, toVote, name }))} />}
          </View>
        </Ticket>
      )}

      {story.length > 0 && (
        <Section card title="Da raccontare" gap={8}>
          <View testID="story" style={{ gap: 8 }}>
            {story.map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ paddingTop: 2 }}><Icon name="flame" size={18} color={c.warm} /></View>
                <Text style={{ flex: 1 }}>{line}</Text>
              </View>
            ))}
          </View>
        </Section>
      )}

      {!voting && (
        <Section title="Pagelle" right={iPlayed && d.ratings.some((r) => r.member_id === me.id && r.rating !== null) && <Button small kind="plain" title="Rivedi la tua" onPress={() => router.push(`/match/${m.id}/reveal`)} style={{ paddingHorizontal: 0 }} />}>
          <Pagelle match={m} ratings={d.ratings} roster={d.roster} />
          {canSeeVotes(m, isAdmin) && d.ratings.some((r) => r.votes_count > 0) && (
            <Group>
              <Row testID="open-votes" icon="eye" title="Chi ha dato quale voto" subtitle={visibilityOf(m) === 'everyone' ? 'Voti palesi' : 'Lo vedono solo gli admin'} onPress={() => router.push(`/match/${m.id}/votes`)} />
            </Group>
          )}
        </Section>
      )}

      {((m.score_a ?? 0) > 0 || d.goals.length > 0 || d.roster.some((r) => r.played && r.extra_assists)) && (
        <Section card title="Gol">
          <GoalList goals={d.goals} roster={d.roster} match={m} />
        </Section>
      )}
      <Section card title={m.internal ? 'Squadre' : 'Formazione'} right={m.internal ? undefined : <Num size={23}>{lineup.formation}</Num>}>
        <Lineups match={m} lineup={lineup} />
      </Section>
      <Group>
        <Row testID="share-poster" icon="share" title="Manda la locandina nel gruppo" chevron={false} onPress={poster.share} />
        <PayRow d={d} />
        <FeeRow d={d} canManage={canManage} />
        {canManage && <Row testID="correct-result" icon="edit" title="Correggi risultato o formazione" onPress={() => router.push(`/match/${m.id}/result`)} />}
        {(voting ? canManage : canGovern) && <Row testID="manage-voting" icon="scale" title={voting ? 'Gestisci la votazione' : 'Riapri la votazione'} onPress={() => router.push(`/match/${m.id}/voting`)} />}
      </Group>
      {poster.frame}
    </>
  );
}
