import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { Crest } from '@/components/club/Crest';
import { Form } from '@/components/charts/Form';
import { PushPrompt } from '@/components/home/PushPrompt';
import { VoteCall } from '@/components/home/VoteCall';
import { MatchRow } from '@/components/match/MatchRow';
import { NextMatch } from '@/components/match/NextMatch';
import { ShirtScore } from '@/components/match/Score';
import { isExpiredPoll, isOver, useMatch, useUpcomingAttendance } from '@/data/hooks';
import { debtsQuery, inboxQuery, openBallotsQuery } from '@/data/queries';
import { XpBar } from '@/components/player/XpBar';
import { PROVISIONAL_BELOW } from '@/domain/cards';
import { fmtXp, overallOf, shownOverall, XP_PER_POINT } from '@/domain/xp';
import type { CardStyle, Match, Stats } from '@/domain/types';
import { count, fmtDay, formatCode, joinNames, timeLeft, fmtVote } from '@/lib/format';
import { fmtEuro } from '@/lib/money';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { shareInvite } from '@/state/invite';
import { useSeen } from '@/state/seen';
import { useCurrentLeague, useSession } from '@/state/session';
import { usePendingInvite } from '@/state/usePendingInvite';
import { radius, useTheme, voteColor } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button, IconButton } from '@/ui/Button';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

export default function Home() {
  const { c } = useTheme();
  const { league, me, canManage } = useCurrentLeague();
  const { leagues, selectLeague } = useSession();
  // con una lega sola non c'e' niente da cambiare: il nome apre la lega
  const several = (leagues?.length ?? 0) > 1;
  const data = useLeagueData();
  const inbox = useQuery(inboxQuery).data ?? [];
  const ballots = useQuery(openBallotsQuery).data ?? [];
  const attendanceOf = useUpcomingAttendance();
  const now = useNow();
  usePendingInvite();

  const scheduled = data.matches.filter((m) => m.status === 'scheduled');
  const upcoming = scheduled.filter((m) => !isOver(m, now) && !isExpiredPoll(m, now)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const toChoose = canManage ? scheduled.filter((m) => isExpiredPoll(m, now)) : [];
  const next = upcoming[0];
  const over = scheduled.filter((m) => isOver(m, now));
  const toRecord = canManage ? over : [];
  // chi ha giocato ma non puo' inserire il risultato sa almeno che le pagelle stanno arrivando
  const coming = canManage ? undefined : over.find((m) => now - new Date(m.starts_at).getTime() < 3 * 86_400_000 && attendanceOf(m.id).mine?.in_squad);
  const toVote = [...ballots].sort((a, b) => Number(b.league_id === league.id) - Number(a.league_id === league.id) || a.closes_at.localeCompare(b.closes_at));
  const last = data.matches.find((m) => m.status === 'closed' || m.status === 'voting');
  // le pagelle uscite da poco: finche' non le apri te le si ricorda
  const fresh = data.matches.find((m) => m.status === 'closed' && now - new Date(m.starts_at).getTime() < 10 * 86_400_000);
  const debt = useQuery(debtsQuery(league.id)).data?.find((d) => d.member_id === me.id);
  // per due settimane la stagione archiviata si rivede da qui, poi resta in Bacheca
  const justEnded = data.seasons.find((s) => s.ended_at && now - new Date(s.ended_at).getTime() < 14 * 86_400_000);
  // mentre si vota l'ultima partita viene prima della prossima; se manca il tuo voto c'e' gia' VoteCall
  const lastCard = last && !toVote.some((b) => b.match_id === last.id) && <LastMatch id={last.id} />;

  return (
    <Screen
      refresh
      loading={data.loading}
      title=""
      header={
        <>
          <Pressable
            testID="switch-league"
            accessibilityRole="button"
            accessibilityLabel={`${league.name}. ${several ? 'Cambia lega' : 'Apri la lega'}`}
            onPress={() => router.push(several ? '/league/switch' : '/league')}
            style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed && { opacity: 0.6 }]}>
            <Crest height={46} />
            <Text v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{league.name}</Text>
            {several && <Icon name="down" size={18} color={c.dim} />}
          </Pressable>
          <IconButton testID="inbox" filled="surface" icon="bell" label="Notifiche" badge={inbox.some((n) => !n.read_at)} onPress={() => router.push('/notifications')} />
        </>
      }>
      {data.loading ? <Loading of={data.essential}><HomeSkeleton /></Loading> : body()}
    </Screen>
  );

  function body() {
    const alone = data.active.length === 1;
    return (
      <>
        <Text v="title" numberOfLines={1} adjustsFontSizeToFit>Ciao, {data.name(me.id)}</Text>
        {(toVote.length > 0 || toRecord.length > 0 || toChoose.length > 0) && (
          <View style={{ gap: 10 }}>
            {toVote.map((b) => {
              if (b.league_id === league.id) return <VoteCall key={b.match_id} matchId={b.match_id} missing={b.missing} closesAt={b.closes_at} />;
              return (
                <Todo
                  key={b.match_id}
                  testID="todo-vote-elsewhere"
                  icon="star"
                  title="Fai le pagelle"
                  body={`${leagues?.find((l) => l.id === b.league_id)?.name ?? 'Altra lega'}: ${count(b.missing, 'compagno', 'compagni')} da votare, ancora ${timeLeft(b.closes_at, now)}`}
                  onPress={() => { selectLeague(b.league_id); router.push(`/match/${b.match_id}/vote`); }}
                />
              );
            })}
            {toChoose.map((m) => (
              <Todo key={m.id} testID="todo-date" icon="ball" title="Quando si è giocato?" body="Il sondaggio è scaduto: scegli la data, o proponine altre" onPress={() => router.push(`/match/${m.id}/dates`)} />
            ))}
            {toRecord.map((m) => (
              <Todo key={m.id} testID="todo-result" icon="ball" title="Com'è finita?" body={`${fmtDay(m.starts_at)}: inserisci il risultato e partono le pagelle`} onPress={() => router.push(`/match/${m.id}/result`)} />
            ))}
          </View>
        )}
        {fresh && <RevealCall key={fresh.id} match={fresh} />}
        {coming && (
          <Group><Row testID="votes-coming" icon="star" title="Pagelle in arrivo" subtitle="Si aprono appena chi organizza inserisce il risultato. Ti avvisiamo." onPress={() => router.push(`/match/${coming.id}`)} /></Group>
        )}
        {last?.status === 'voting' && lastCard}
        {justEnded && (
          <Group><Row testID="open-recap" icon="trophy" title={`La stagione ${justEnded.name} in breve`} subtitle="I numeri della squadra, i tuoi e i premi" onPress={() => router.push(`/season/${justEnded.id}/recap`)} /></Group>
        )}

        {next ? (
          <NextMatch match={next} who={attendanceOf(next.id)} />
        ) : (
          <Empty
            icon="calendarPlus"
            title="Nessuna partita in programma"
            body={canManage ? 'Scegli giorno e campo: i ragazzi ricevono la convocazione.' : 'Quando qualcuno ne organizza una, la trovi qui e ti avvisiamo.'}
            action={canManage ? 'Organizza una partita' : undefined}
            onAction={() => router.push('/match/new')}
          />
        )}
        {upcoming.length > 1 && (
          <Section title="Poi" right={upcoming.length > 4 && <Button small kind="plain" title="Tutte" onPress={() => router.push('/matches')} style={{ paddingHorizontal: 0 }} />}>
            <Group>{upcoming.slice(1, 4).map((m) => <MatchRow key={m.id} match={m} who={attendanceOf(m.id)} />)}</Group>
          </Section>
        )}

        {alone && (
          <Section title="Chiama gli altri">
            <Text tone="dim">Per ora ci sei solo tu. Manda il codice {formatCode(league.invite_code)} nel gruppo.</Text>
            <Button icon="share" title="Condividi l'invito" onPress={() => void shareInvite(league, league.invite_code)} />
          </Section>
        )}

        {!!debt?.cents && (
          <Group>
            <Row testID="my-debt" icon="wallet" title={`Devi ${fmtEuro(debt.cents)}`} subtitle={`Quote da pagare: ${count(debt.matches, 'partita', 'partite')}`} onPress={() => router.push('/league/money')} />
          </Group>
        )}
        <PushPrompt />
        {last?.status === 'closed' && lastCard}
        <MyCard />
      </>
    );
  }
}

/** Le pagelle sono uscite e non hai ancora girato la tua carta. */
function RevealCall({ match }: { match: Match }) {
  const { me } = useCurrentLeague();
  const { data } = useMatch(match.id);
  const seen = useSeen(`reveal.${match.id}`);
  // senza voto non c'e' niente da scoprire: chiamare a vuoto stanca
  if (seen !== false || !data?.ratings.some((r) => r.member_id === me.id && r.rating !== null)) return null;
  return <Todo testID="todo-reveal" news icon="star" title="Pagelle uscite" body={`${fmtDay(match.starts_at)}: scopri il tuo voto`} onPress={() => router.push(`/match/${match.id}/reveal`)} />;
}

/**
 * Cosa aspetta proprio te, in una riga. L'oro pieno e' solo per quello che devi fare (come VoteCall);
 * il granata per una cosa bella da scoprire, cosi' le due non si fanno concorrenza.
 */
function Todo({ icon, title, body, onPress, testID, news }: { icon: 'star' | 'ball'; title: string; body: string; onPress: () => void; testID: string; news?: boolean }) {
  const { c } = useTheme();
  const [fill, tone, dot, mark] = news ? [c.primary, 'onPrimary' as const, c.highlight, c.onHighlight] : [c.accent, 'onAccent' as const, c.onAccent, c.accent];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, paddingLeft: 20, borderRadius: radius.surface, backgroundColor: fill }, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1 }}>
        <Text v="heading" tone={tone}>{title}</Text>
        <Text v="small" tone={tone}>{body}</Text>
      </View>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: dot, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={mark} /></View>
    </Pressable>
  );
}

function LastMatch({ id }: { id: string }) {
  const { c } = useTheme();
  const now = useNow();
  const { me } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const { data } = useMatch(id);
  if (!data) return <Skeleton height={170} />;
  const mvps = data.ratings.filter((r) => r.is_mvp);
  const mine = data.ratings.find((r) => r.member_id === me.id);
  const waiting = data.voting.filter((v) => v.can_vote && !v.done).map((v) => name(v.member_id)).sort((a, b) => a.localeCompare(b, 'it'));
  return (
    <Section card>
      <Pressable testID="last-match" accessibilityRole="button" onPress={() => router.push(`/match/${id}`)} style={({ pressed }) => [{ gap: 16 }, pressed && { opacity: 0.8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text v="heading">L&apos;ultima</Text>
            <Text v="small" tone="dim">{fmtDay(data.match.starts_at)}</Text>
          </View>
          <ShirtScore match={data.match} width={78} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {mvps.length > 0 ? (
            <>
              <Avatar member={member(mvps[0].member_id)} size={44} ring={c.highlight} />
              <View style={{ flex: 1 }}>
                <Text v="strong" numberOfLines={1}>{mvps.map((r) => name(r.member_id)).join(' e ')}</Text>
                <Text v="small" tone="dim">MVP con {fmtVote(mvps[0].rating!)}</Text>
              </View>
            </>
          ) : (
            <Text v="small" tone="dim" style={{ flex: 1 }}>{data.match.status === 'voting' ? `${waiting.length ? `Per le pagelle ${waiting.length === 1 ? 'manca' : 'mancano'} ${joinNames(waiting)}. ` : ''}Escono al massimo fra ${timeLeft(data.match.voting_closes_at!, now)}.` : 'Niente pagelle per questa partita.'}</Text>
          )}
          {mine && mine.rating !== null && (
            <View style={{ alignItems: 'flex-end' }}>
              <Num size={29} color={voteColor(mine.rating, c)}>{fmtVote(mine.rating)}</Num>
              <Text v="small" tone="dim">{mine.is_mvp ? 'Sei tu' : 'Il tuo voto'}</Text>
            </View>
          )}
        </View>
      </Pressable>
    </Section>
  );
}

function MyCard() {
  const { me } = useCurrentLeague();
  const { member, career, cardOf, playerOf, startsSeason } = useLeagueData();
  const { width } = useWindowDimensions();
  const m = member(me.id);
  if (!m) return null;
  const s = career.get(me.id);
  return (
    <Pressable testID="my-card" accessibilityRole="button" accessibilityLabel="La tua carta. Aprila a tutto schermo" onPress={() => router.push(`/player/${me.id}/card`)} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <Section card title="La tua carta" gap={16} right={<Text v="small" tone="dim">di sempre</Text>}>
        <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
          <PlayerCard compact player={playerOf(m)} stats={s} card={cardOf(me.id)} width={Math.min(170, width * 0.38)} />
          <View style={{ flex: 1, gap: 14 }}>
            <NextGoal stats={s} style={m.card_style} newSeason={startsSeason(me.id)} />
            {s && s.form.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text v="small" tone="dim">Ultime pagelle</Text>
                <Form values={s.form} small />
              </View>
            )}
          </View>
        </View>
      </Section>
    </Pressable>
  );
}

/** Cosa ha dato l'ultima partita e quanto manca al prossimo punto. */
function NextGoal({ stats, style, newSeason }: { stats: Stats | undefined; style?: CardStyle; newSeason: boolean }) {
  if (!stats?.rated) return <Text>Si parte da 60: gioca e fatti votare per salire.</Text>;
  if (newSeason) {
    return (
      <View style={{ gap: 10 }}>
        <Text>Stagione nuova: <Text v="strong">riparti da {shownOverall(overallOf(stats))}</Text>, in base a com&apos;è andata finora.</Text>
        <XpBar overall={overallOf(stats)} style={style} />
      </View>
    );
  }
  const gained = Math.round((stats.overall_delta ?? 0) * XP_PER_POINT);
  const left = PROVISIONAL_BELOW - stats.rated;
  return (
    <View style={{ gap: 10 }}>
      <Text><Text v="strong" tone={gained < 0 ? 'warm' : 'good'}>{fmtXp(gained)}</Text> con l&apos;ultima.</Text>
      <XpBar overall={overallOf(stats)} style={style} />
      {left > 0 && <Text v="small" tone="dim">{left === 1 ? 'La prossima vale' : `Le prossime ${left} valgono`} doppio.</Text>}
    </View>
  );
}

const HomeSkeleton = () => (
  <>
    <Skeleton height={430} />
    <Skeleton height={140} />
    <View style={{ flexDirection: 'row', gap: 18 }}><Skeleton height={230} width={165} /><View style={{ flex: 1, gap: 12 }}><Skeleton height={60} /><Skeleton height={40} /></View></View>
  </>
);
