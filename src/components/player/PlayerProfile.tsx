import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { PlayerCard } from '@/components/card/PlayerCard';
import { Form } from '@/components/charts/Form';
import { Gauge } from '@/components/charts/Gauge';
import { RatingChart } from '@/components/charts/RatingChart';
import { gamesQuery, historyQuery, partnershipsQuery, reliabilityQuery } from '@/data/queries';
import { AWARD_NAME, awardsOf, isProvisional, MILESTONE_LABEL, milestonesReached, nextMilestone, PROVISIONAL_BELOW } from '@/domain/cards';
import { roleAverages, roleHighlights } from '@/domain/explain';
import { canEditMember, ROLE_LABEL } from '@/domain/permissions';
import { ageOn, FOOT_LABEL } from '@/domain/person';
import { ROLE_NAME } from '@/domain/roles';
import { fmtXp, overallOf, progressOf, shownOverall, XP_PER_POINT } from '@/domain/xp';
import { nemesisOf } from '@/domain/story';
import { bondsOf, streaksOf, type Bond } from '@/domain/team';
import type { CardStyle, HistoryEntry, Member, Season, Stats } from '@/domain/types';
import { count, fmtVote } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/controls';
import { Loading, Skeleton } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';
import { HistoryRow } from './HistoryRow';
import { PigFlag } from './PigFlag';
import { StatTable } from './StatTable';
import { missingXp, XpLines } from './XpBar';

const joinRoles = (m: Member) => [ROLE_NAME[m.primary_role], m.secondary_role && ROLE_NAME[m.secondary_role].toLowerCase()].filter(Boolean).join(', anche ');

const facts = (m: Member) => {
  const age = ageOn(m.birth_date);
  return [m.shirt_number != null && `maglia ${m.shirt_number}`, age !== null && `${age} anni`, m.foot && (m.foot === 'both' ? 'usa entrambi i piedi' : `piede ${FOOT_LABEL[m.foot].toLowerCase()}`)].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase());
};

/** Tutto su un giocatore: la carta, i numeri che contano per il suo ruolo, l'andamento, la bacheca. */
export function PlayerProfile({ member: m, own }: { member: Member; own?: boolean }) {
  const { width } = useWindowDimensions();
  const { league, me, isAdmin, canGovern, canManage } = useCurrentLeague();
  const { career, current, cardOf, playerOf, seasons, season, archive, active: players } = useLeagueData();
  const query = useQuery(historyQuery(league.id, m.id));
  const history = query.data;
  const [tab, setTab] = useState<'season' | 'career'>('season');
  const all = career.get(m.id);
  const now = current.get(m.id);
  // dal proprio profilo il confronto parte con il compagno piu' forte, e poi si cambia
  const rival = players.filter((p) => p.id !== me.id).sort((a, b) => overallOf(career.get(b.id)) - overallOf(career.get(a.id)))[0];
  const ordered = [...(history ?? [])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const recent = [...ordered].reverse();
  const thisSeason = ordered.filter((h) => h.season_id === season?.id);
  // la scheda del giocatore nella lega: ruolo di un iscritto, dati di un ospite, chi e' stato rimosso
  const active = m.status === 'active';
  const manage = m.id !== me.id && canEditMember(me.role, m) && (active || (canGovern && m.status === 'removed'))
    && (!active ? 'Riammetti' : m.is_guest ? 'Gestisci' : isAdmin ? (width < 360 ? ROLE_LABEL[m.role] : `Ruolo: ${ROLE_LABEL[m.role].toLowerCase()}`) : 'Gestisci');
  const lastRated = recent.find((h) => h.status === 'closed');

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
        <Pressable testID="open-card" accessibilityRole="button" accessibilityHint="Apre la carta a tutto schermo" onPress={() => router.push(`/player/${m.id}/card`)} style={({ pressed }) => [{ gap: 4 }, pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }]}>
          <PlayerCard compact player={playerOf(m)} stats={all} card={cardOf(m.id)} width={Math.min(190, width * 0.45)} />
          {all && <Text v="tiny" tone="dim" center>Numeri di sempre</Text>}
        </Pressable>
        <View style={{ flex: 1, gap: 10 }}>
          <View>
            {!own && <Text v="title" numberOfLines={2} adjustsFontSizeToFit>{m.name}</Text>}
            {m.full_name && (own || m.full_name !== m.name) && <Text v={own ? 'strong' : 'body'} tone={own ? 'text' : 'dim'}>{m.full_name}</Text>}
            <Text v="small" tone="dim">{joinRoles(m)}{m.is_guest ? '. Ospite' : m.status !== 'active' ? '. Non è più nella lega' : ''}</Text>
          </View>
          {cardOf(m.id).kind === 'porcobaleno' && (
            <View testID="pig-flag" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><PigFlag size={20} /><Text v="smallStrong" style={{ flexShrink: 1 }}>Porcobaleno della partita</Text></View>
          )}
          {facts(m) && <Text v="small" tone="dim">{facts(m)}</Text>}
          {m.bio && <Text v="small">{m.bio}</Text>}
          <View style={{ alignItems: 'flex-start', gap: 8 }}>
            {m.id === me.id ? (
              <>
                <Button testID="edit-profile" small kind="secondary" title={width < 360 ? 'Modifica' : 'Modifica il profilo'} onPress={() => router.push('/settings/profile')} style={styles.wide} />
                {rival && all && <Button testID="compare-own" small kind="secondary" title="Confronta" onPress={() => router.push({ pathname: '/compare', params: { a: me.id, b: rival.id } })} style={styles.wide} />}
              </>
            ) : (
              <Button testID="compare" small kind="secondary" title={width < 360 ? 'Confronta' : 'Confronta con te'} onPress={() => router.push({ pathname: '/compare', params: { a: me.id, b: m.id } })} style={styles.wide} />
            )}
            {manage && <Button testID="manage-player" small kind="plain" icon={m.is_guest ? 'edit' : 'shield'} title={manage} onPress={() => router.push({ pathname: '/league/member', params: { id: m.id } })} style={{ paddingHorizontal: 0 }} />}
          </View>
        </View>
      </View>

      {!all ? (
        <Text tone="dim">{own ? 'I tuoi numeri compaiono dopo la prima partita registrata.' : `${m.name} non ha ancora giocato in questa lega.`}</Text>
      ) : (
        <>
          {/* senza una partita votata l'Overall e' fermo a 60: prima vengono presenze, gol e risultati */}
          {all.rated > 0
            ? <OverallNow stats={all} last={lastRated} style={m.card_style} />
            : <Text testID="overall-waiting" v="small" tone="dim">L&apos;Overall parte da 60 e si muove solo con le partite votate. Il resto si conta comunque.</Text>}
          {!history ? <Loading of={query}><Skeleton height={200} /></Loading> : recent.length > 0 && (
            <Section title="Ultime partite" gap={12}>
              <View testID="last-matches"><Group>{recent.slice(0, SHOWN).map((h) => <HistoryRow key={h.match_id} h={h} />)}</Group></View>
              {recent.length > SHOWN && <Button testID="all-matches" small kind="secondary" title={`Tutte e ${recent.length}`} onPress={() => router.push(`/player/${m.id}/matches`)} />}
            </Section>
          )}
          <Segmented value={tab} onChange={setTab} options={[{ value: 'season', label: season?.name ?? 'Stagione', testID: 'profile-season' }, { value: 'career', label: 'Di sempre', testID: 'profile-career' }]} />
          {tab === 'season' && (
            <>
              {now ? <Numbers role={m.primary_role} s={now} /> : <Text tone="dim">Nessuna partita in questa stagione.</Text>}
              <Trend history={thisSeason} />
            </>
          )}
          {tab === 'career' && (
            <>
              <Numbers role={m.primary_role} s={all} />
              <Trend history={ordered} />
              {history && <Trophies id={m.id} stats={all} archive={archive} history={history} />}
              <Bonds id={m.id} />
              {seasons.length > 1 && <Path history={ordered} seasons={seasons} />}
            </>
          )}
          {canManage && !m.is_guest && <Reliability id={m.id} />}
        </>
      )}
    </>
  );
}

/** Le ultime partite in cima al profilo: le altre sono nell'elenco completo, per stagione. */
const SHOWN = 3;

/** Chi aveva detto di si' e poi non c'era. Lo vede solo chi organizza, e nessuna classifica lo mette in fila. */
function Reliability({ id }: { id: string }) {
  const { league } = useCurrentLeague();
  const r = useQuery(reliabilityQuery(league.id, id)).data;
  if (!r || (!r.confirmed && !r.late)) return null;
  const came = r.confirmed ? `Presente ${r.confirmed - r.missed} volte su ${r.confirmed} confermate` : 'Nessuna partita giocata dopo aver confermato';
  const notes = [r.missed > 0 && count(r.missed, 'assenza dopo aver confermato', 'assenze dopo aver confermato'), r.late > 0 && count(r.late, 'ritiro nelle ultime 24 ore', 'ritiri nelle ultime 24 ore')].filter(Boolean).join(', ');
  return (
    <Section title="Solo per chi organizza">
      <Group>
        <Row testID="reliability" title={came} subtitle={notes || 'Mai mancato dopo aver confermato'} titleLines={2} />
      </Group>
    </Section>
  );
}

function Trend({ history }: { history: HistoryEntry[] }) {
  // il grafico disegna le partite votate: con meno di due la scheda resterebbe vuota
  if (history.filter((h) => h.rating !== null && h.overall_after !== null).length < 2) return null;
  return (
    <Section card title="Andamento" gap={16}>
      <RatingChart history={history} onOpen={(id) => router.push(`/match/${id}`)} />
    </Section>
  );
}

/** L'Overall spiegato: quanto manca al prossimo punto, cosa ha dato l'ultima partita e come si calcola. */
function OverallNow({ stats, last, style }: { stats: Stats; last: HistoryEntry | undefined; style?: CardStyle }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const narrow = useWindowDimensions().width < 360;
  const overall = overallOf(stats);
  const provisional = isProvisional(stats);
  return (
    <Section card gap={16}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
        <Gauge share={progressOf(overall).have / XP_PER_POINT}><Num bold size={60}>{shownOverall(overall)}</Num></Gauge>
        <View style={{ flex: 1, gap: 2 }}>
          <Text v="heading">{!provisional ? 'Overall' : narrow ? 'Provvisorio' : 'Overall provvisorio'}</Text>
          <Text v="small" tone="dim">{missingXp(overall, style)}</Text>
          {provisional && <Text v="small" tone="dim">Definitivo fra {count(PROVISIONAL_BELOW - stats.rated, 'partita votata', 'partite votate')}</Text>}
        </View>
      </View>
      {stats.form.length > 0 && (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text v="strong">{stats.form.length === 1 ? 'Ultima pagella' : `Ultime ${stats.form.length} pagelle`}</Text>
            <Num size={27}>{fmtVote(stats.form_avg!)}</Num>
          </View>
          <Form values={stats.form} />
        </View>
      )}
      {last?.xp && last.rating !== null && (
        <Animated.View layout={LinearTransition.duration(220)} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text v="strong">Ultima partita</Text>
            <Text v="strong" tone={last.xp.total < 0 ? 'warm' : 'good'}>{fmtXp(last.xp.total)}</Text>
          </View>
          {open && <Animated.View entering={FadeIn.duration(220)}><XpLines xp={last.xp} rating={last.rating} before={last.overall_before ?? overall} /></Animated.View>}
        </Animated.View>
      )}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginVertical: -8 }}>
        <Text v="smallStrong" tone="accentInk">Come si calcola</Text>
        <View style={open && { transform: [{ rotate: '180deg' }] }}><Icon name="down" size={16} color={c.accentInk} /></View>
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 8 }}>
          <Text tone="dim">Si parte da 60. Ogni partita votata dà o toglie XP, e 50 XP valgono un punto.</Text>
          <Text tone="dim">Il voto conta rispetto al tuo Overall: al 72 il voto alla pari è 7,2, mezzo voto in più vale 25 XP e mezzo in meno li toglie. Aiutano anche esserci, gol, assist, MVP e, per chi difende, subire meno gol del solito.</Text>
          <Text tone="dim">Le prime {PROVISIONAL_BELOW} partite valgono doppio. Chi salta una partita non perde nulla.</Text>
          <Text tone="dim">A ogni stagione nuova non si torna a 60: chi aveva finito a 90 riparte da 75, chi a 70 da 65. Chi va forte per più stagioni parte sempre più in alto: dopo due da 90, da 81.</Text>
        </Animated.View>
      )}
    </Section>
  );
}

function Numbers({ role, s }: { role: Member['primary_role']; s: Stats }) {
  // senza pagelle le caselle dei voti resterebbero vuote
  const voted = s.rated > 0;
  const byRole = voted ? roleAverages(s) : [];
  const highlights = roleHighlights(role, s).filter((h) => voted || h.value !== '–');
  return (
    <View style={{ gap: 14 }}>
      <Section card>
      <StatTable
        stats={[
          { label: 'Presenze', value: String(s.played) },
          ...(voted ? [{ label: 'Media voto', value: s.avg_rating !== null ? fmtVote(s.avg_rating) : '–' }, { label: 'MVP', value: String(s.mvps) }] : []),
          { label: 'Gol', value: String(s.goals) },
          { label: 'Assist', value: String(s.assists) },
          { label: 'Vinte, pari, perse', value: `${s.wins}-${s.draws}-${s.losses}` },
        ]}
        columns={voted ? 3 : 2}
      />
      </Section>
      {byRole.length > 0 && (
        <Section title="Media voto per ruolo">
          <Group>
            {byRole.map((r) => <Row key={r.role} testID={`role-average-${r.role}`} title={ROLE_NAME[r.role]} subtitle={count(r.played, 'partita', 'partite')} value={r.avg !== null ? fmtVote(r.avg) : 's.v.'} />)}
          </Group>
        </Section>
      )}
      {(highlights.length > 0 || s.own_goals > 0) && (
        <Group>
          {highlights.map((h) => <Row key={h.label} title={h.label} value={h.value} />)}
          {s.own_goals > 0 && <Row title="Autogol" value={String(s.own_goals)} />}
        </Group>
      )}
    </View>
  );
}

/** Da quante partite una serie merita una riga. */
const STREAK = 3;

function Trophies({ id, stats, archive, history }: { id: string; stats: Stats; history: HistoryEntry[]; archive: ReturnType<typeof useLeagueData>['archive'] }) {
  const { c } = useTheme();
  const { matches } = useLeagueData();
  const awards = archive.flatMap((a) => awardsOf(a.awards, id).map((kind) => ({ kind, season: a.season })));
  const best = new Map(milestonesReached(stats).map((m) => [m.kind, m]));
  const next = nextMilestone(stats);
  const { present, scoring } = streaksOf(history, matches);
  if (!awards.length && !best.size && !next) return null;
  return (
    <Section title="Premi e traguardi">
      <Group>
        {present >= STREAK && <Row left={<Icon name="flame" size={22} color={c.warm} />} title={`${present} partite di fila`} subtitle="Senza saltarne una" />}
        {scoring >= STREAK && <Row left={<Icon name="flame" size={22} color={c.warm} />} title={`A segno da ${scoring} partite`} subtitle="La striscia è ancora aperta" />}
        {awards.map((a) => <Row key={`${a.season.id}${a.kind}`} left={<Icon name="trophy" size={22} color={c.accentInk} />} title={AWARD_NAME[a.kind]} subtitle={`Stagione ${a.season.name}`} onPress={() => router.push(`/season/${a.season.id}`)} />)}
        {[...best.values()].map((m) => <Row key={m.kind} left={<Icon name="medal" size={22} color={c.text} />} title={`${m.value} ${MILESTONE_LABEL[m.kind]}`} />)}
        {next && <Row left={<Icon name="flag" size={22} color={c.faint} />} title={`${next.value} ${MILESTONE_LABEL[next.kind]}`} subtitle={`${next.missing === 1 ? 'Manca' : 'Mancano'} ${next.missing}`} />}
      </Group>
    </Section>
  );
}

/** Con chi si trova meglio in campo. Si apre il confronto. */
function Bonds({ id }: { id: string }) {
  const { league } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const bonds = bondsOf(useQuery(partnershipsQuery(league.id, null)).data ?? [], id);
  const nemesis = nemesisOf(useQuery(gamesQuery(league.id)).data ?? [], id);
  if (!bonds.length && !nemesis) return null;
  const detail = (b: Bond) => (b.kind === 'wins' ? `Insieme ${count(b.wins, 'vittoria', 'vittorie')} su ${b.played}` : b.kind === 'given' ? `${b.count} assist per i suoi gol` : `${b.count} assist ricevuti`);
  return (
    <Section title={nemesis ? 'Intese e rivalità' : 'Intese'}>
      <Group>
        {bonds.map((b) => <Row key={b.kind} testID={`bond-${b.kind}`} left={<Avatar member={member(b.mate)} size={40} />} title={name(b.mate)} subtitle={detail(b)} onPress={() => router.push({ pathname: '/compare', params: { a: id, b: b.mate } })} />)}
        {nemesis && <Row testID="nemesis" left={<Avatar member={member(nemesis.rival)} size={40} />} title={name(nemesis.rival)} subtitle={`Bestia nera: ${nemesis.losses} sconfitte su ${nemesis.played} da avversari`} onPress={() => router.push({ pathname: '/compare', params: { a: id, b: nemesis.rival } })} />}
      </Group>
    </Section>
  );
}

/** Una riga per stagione: il percorso negli anni. */
function Path({ history, seasons }: { history: HistoryEntry[]; seasons: Season[] }) {
  const rows = seasons.flatMap((season) => {
    const list = history.filter((h) => h.season_id === season.id);
    if (!list.length) return [];
    const rated = list.filter((h) => h.rating !== null);
    const end = [...rated].reverse().find((h) => h.overall_after !== null)?.overall_after;
    const start = rated[0]?.overall_before;
    return [{
      season,
      end,
      text: `${start ? `Partito da ${shownOverall(start)}, ` : ''}${count(list.length, 'partita', 'partite')}, ${list.reduce((a, h) => a + h.goals, 0)} gol, ${list.reduce((a, h) => a + h.assists, 0)} assist${rated.length ? `, media ${fmtVote(rated.reduce((a, h) => a + h.rating!, 0) / rated.length)}` : ''}`,
    }];
  });
  if (rows.length < 2) return null;
  return (
    <Section title="Stagione per stagione">
      <Group>{rows.map((r) => <Row key={r.season.id} title={r.season.name} subtitle={r.text} right={<Num size={29}>{r.end ? shownOverall(r.end) : '–'}</Num>} onPress={() => router.push(`/season/${r.season.id}`)} />)}</Group>
      <Text v="small" tone="dim">A destra l&apos;Overall con cui è finita la stagione.</Text>
    </Section>
  );
}

const styles = StyleSheet.create({ wide: { alignSelf: 'stretch', paddingHorizontal: 8 } });
