import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { Form } from '@/components/charts/Form';
import { Gauge } from '@/components/charts/Gauge';
import { RatingChart } from '@/components/charts/RatingChart';
import { historyQuery, partnershipsQuery } from '@/data/queries';
import { AWARD_NAME, awardsOf, isProvisional, MILESTONE_LABEL, milestonesReached, nextMilestone, PROVISIONAL_BELOW } from '@/domain/cards';
import { roleHighlights } from '@/domain/explain';
import { canEditMember, ROLE_LABEL } from '@/domain/permissions';
import { ageOn, FOOT_LABEL } from '@/domain/person';
import { ROLE_NAME } from '@/domain/roles';
import { fmtXp, overallOf, progressOf, shownOverall, XP_PER_POINT } from '@/domain/xp';
import { bondsOf, streaksOf, type Bond } from '@/domain/team';
import type { CardStyle, HistoryEntry, Member, Season, Stats } from '@/domain/types';
import { count, fmtAvg, fmtFixed } from '@/lib/format';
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
  return [age !== null && `${age} anni`, m.foot && (m.foot === 'both' ? 'usa entrambi i piedi' : `piede ${FOOT_LABEL[m.foot].toLowerCase()}`)].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase());
};

/** Tutto su un giocatore: la carta, i numeri che contano per il suo ruolo, l'andamento, la bacheca. */
export function PlayerProfile({ member: m, own }: { member: Member; own?: boolean }) {
  const { width } = useWindowDimensions();
  const { league, me, isAdmin, canGovern } = useCurrentLeague();
  const { career, current, cardOf, playerOf, seasons, season, archive } = useLeagueData();
  const query = useQuery(historyQuery(league.id, m.id));
  const history = query.data;
  const [scope, setScope] = useState<'season' | 'career'>('season');
  const all = career.get(m.id);
  const s = scope === 'season' ? current.get(m.id) : all;
  const ordered = [...(history ?? [])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const recent = [...ordered].reverse();
  // la scheda del giocatore nella lega: ruolo di un iscritto, dati di un ospite, chi e' stato rimosso
  const active = m.status === 'active';
  const manage = m.id !== me.id && canEditMember(me.role, m) && (active || (canGovern && m.status === 'removed'))
    && (!active ? 'Riammetti' : m.is_guest ? 'Gestisci' : isAdmin ? (width < 360 ? ROLE_LABEL[m.role] : `Ruolo: ${ROLE_LABEL[m.role].toLowerCase()}`) : 'Gestisci');
  const lastRated = recent.find((h) => h.status === 'closed');

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
        <Pressable testID="open-card" accessibilityRole="button" accessibilityHint="Apre la carta a tutto schermo" onPress={() => router.push(`/player/${m.id}/card`)} style={({ pressed }) => pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }}>
          <PlayerCard compact player={playerOf(m)} stats={all} card={cardOf(m.id)} width={Math.min(190, width * 0.45)} />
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
              <Button testID="edit-profile" small kind="secondary" title={width < 360 ? 'Modifica' : 'Modifica il profilo'} onPress={() => router.push('/settings/profile')} style={styles.wide} />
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
          <OverallNow stats={all} last={lastRated} style={m.card_style} />
          <View style={{ gap: 14 }}>
            <Segmented value={scope} onChange={setScope} options={[{ value: 'season', label: season ? `Stagione ${season.name}` : 'Stagione' }, { value: 'career', label: 'Carriera' }]} />
            {s ? <Numbers role={m.primary_role} s={s} /> : <Text tone="dim">Nessuna partita in questa stagione.</Text>}
          </View>
        </>
      )}

      {!history ? (
        all && <Loading of={query}><Skeleton height={200} /></Loading>
      ) : (
        <>
          {ordered.filter((h) => h.overall_after !== null).length > 1 && (
            <Section card title="Andamento" gap={16}>
              <RatingChart history={ordered} onOpen={(id) => router.push(`/match/${id}`)} />
            </Section>
          )}
          {all && <Trophies id={m.id} stats={all} archive={archive} history={history} />}
          {all && <Bonds id={m.id} />}
          {seasons.length > 1 && <Path history={ordered} seasons={seasons} />}
          {recent.length > 0 && (
            <Section title="Partite" right={recent.length > 5 && <Button testID="all-matches" small kind="plain" title={`Tutte e ${recent.length}`} onPress={() => router.push(`/player/${m.id}/matches`)} style={{ paddingHorizontal: 0 }} />}>
              <Group>{recent.slice(0, 5).map((h) => <HistoryRow key={h.match_id} h={h} />)}</Group>
            </Section>
          )}
        </>
      )}
    </>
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
            <Num size={27}>{fmtAvg(stats.form_avg!)}</Num>
          </View>
          <Form values={stats.form} />
        </View>
      )}
      {last?.xp && last.rating !== null && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text v="strong">Ultima partita</Text>
            <Text v="strong" tone={last.xp.total < 0 ? 'warm' : 'good'}>{fmtXp(last.xp.total)}</Text>
          </View>
          {open && <XpLines xp={last.xp} rating={last.rating} before={last.overall_before ?? overall} />}
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginVertical: -8 }}>
        <Text v="smallStrong" tone="accentInk">Come si calcola</Text>
        <View style={open && { transform: [{ rotate: '180deg' }] }}><Icon name="down" size={16} color={c.accentInk} /></View>
      </Pressable>
      {open && (
        <View style={{ gap: 8 }}>
          <Text tone="dim">Si parte da 60. Ogni partita votata dà o toglie XP, e 50 XP valgono un punto.</Text>
          <Text tone="dim">Il voto conta rispetto al tuo Overall: al 72 il voto alla pari è 7,2, mezzo voto in più vale 20 XP e mezzo in meno li toglie. Aiutano anche esserci, gol, assist, MVP e, per chi difende, subire meno gol del solito.</Text>
          <Text tone="dim">Le prime {PROVISIONAL_BELOW} partite valgono doppio. Chi salta una partita non perde nulla.</Text>
        </View>
      )}
    </Section>
  );
}

function Numbers({ role, s }: { role: Member['primary_role']; s: Stats }) {
  return (
    <View style={{ gap: 14 }}>
      <Section card>
      <StatTable
        stats={[
          { label: 'Presenze', value: String(s.played) },
          { label: 'Media voto', value: s.avg_rating !== null ? fmtFixed(s.avg_rating) : '–' },
          { label: 'MVP', value: String(s.mvps) },
          { label: 'Gol', value: String(s.goals) },
          { label: 'Assist', value: String(s.assists) },
          { label: 'Vinte, pari, perse', value: `${s.wins}-${s.draws}-${s.losses}` },
        ]}
      />
      </Section>
      <Group>
        {roleHighlights(role, s).map((h) => <Row key={h.label} title={h.label} value={h.value} />)}
        {s.own_goals > 0 && <Row title="Autogol" value={String(s.own_goals)} />}
      </Group>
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
    <Section title="Bacheca">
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
  if (!bonds.length) return null;
  const detail = (b: Bond) => (b.kind === 'wins' ? `Insieme ${count(b.wins, 'vittoria', 'vittorie')} su ${b.played}` : b.kind === 'given' ? `${b.count} assist per i suoi gol` : `${b.count} assist ricevuti`);
  return (
    <Section title="Intese">
      <Group>
        {bonds.map((b) => <Row key={b.kind} testID={`bond-${b.kind}`} left={<Avatar member={member(b.mate)} size={40} />} title={name(b.mate)} subtitle={detail(b)} onPress={() => router.push({ pathname: '/compare', params: { a: id, b: b.mate } })} />)}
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
    return [{
      season,
      end,
      text: `${count(list.length, 'partita', 'partite')}, ${list.reduce((a, h) => a + h.goals, 0)} gol, ${list.reduce((a, h) => a + h.assists, 0)} assist${rated.length ? `, media ${fmtAvg(rated.reduce((a, h) => a + h.rating!, 0) / rated.length)}` : ''}`,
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
