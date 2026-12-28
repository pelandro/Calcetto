import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { statsQuery } from '@/data/queries';
import { rank, rankingLabel, RANKINGS, type RankedRow, type RankingKey } from '@/domain/rankings';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { You } from '@/ui/You';
import { Chips, Segmented } from '@/ui/controls';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

export default function Rankings() {
  const { league } = useCurrentLeague();
  const { seasons, season, essential } = useLeagueData();
  const [key, setKey] = useState<RankingKey>('overall');
  const [scope, setScope] = useState<string>('season');
  const seasonId = scope === 'career' ? null : scope === 'season' ? (season?.id ?? null) : scope;
  const stats = useQuery({ ...statsQuery(league.id, seasonId), enabled: scope === 'career' || !!seasonId });
  const { data } = stats;
  const def = RANKINGS.find((r) => r.key === key)!;
  const rows = rank(data ?? [], def, league.ranking_min_matches);
  const official = rows.filter((r) => r.position !== null);
  // a pari merito il primo posto e' di tutti
  const leaders = official.filter((r) => r.position === 1);
  const short = rows.filter((r) => r.position === null);
  const archived = seasons.filter((s) => s.status === 'archived');

  return (
    <Screen refresh title="Classifiche" actions={<Button testID="hall" small kind="secondary" icon="medal" title="Bacheca" onPress={() => router.push('/league/hall')} />} contentStyle={{ gap: 20 }}>
      <View style={{ gap: 12 }}>
        {archived.length > 2 ? (
          <Chips
            value={scope}
            onChange={setScope}
            options={[{ value: 'season', label: season?.name ?? 'Stagione' }, { value: 'career', label: 'Di sempre' }, ...archived.map((s) => ({ value: s.id, label: s.name }))]}
          />
        ) : (
          <Segmented value={scope} onChange={setScope} options={[{ value: 'season', label: season?.name ?? 'Stagione' }, { value: 'career', label: 'Di sempre' }, ...archived.map((s) => ({ value: s.id, label: s.name }))]} />
        )}
        {/* una fila sola, in ordine di famiglia: voti, gol, partite */}
        <Chips value={key} onChange={setKey} options={RANKINGS.map((r) => ({ value: r.key, label: rankingLabel(r, scope === 'career') }))} />
        {key === 'overall' && scope !== 'career' && <Text v="small" tone="dim">A ogni stagione si riparte tutti da 60: può essere diverso dall&apos;Overall sulla carta.</Text>}
      </View>
      {!data ? (
        <Loading of={[...essential, stats]}><Skeleton height={220} /><Skeleton height={300} /></Loading>
      ) : rows.length === 0 ? (
        <Empty icon="trophy" title="Ancora nessuno in classifica" body="Si riempie da sola dopo la prima partita con le pagelle." />
      ) : (
        <>
          {leaders.length === 1 && <Leader row={leaders[0]} label={rankingLabel(def, scope === 'career')} value={def.format(leaders[0].value)} detail={def.detail(leaders[0].stats)} />}
          {leaders.length > 1 && <Tied rows={leaders} label={rankingLabel(def, scope === 'career')} value={def.format(leaders[0].value)} />}
          {official.length > leaders.length && <Group>{official.slice(leaders.length).map((r) => <Line key={r.stats.member_id} row={r} value={def.format(r.value)} detail={def.detail(r.stats)} />)}</Group>}
          {short.length > 0 && (
            <Section title="Fuori classifica" gap={10}>
              <Text v="small" tone="dim">Servono almeno {league.ranking_min_matches} partite votate{scope === 'career' ? '' : ' in questa stagione'}.</Text>
              <Group>{short.map((r) => <Line key={r.stats.member_id} row={r} value={def.format(r.value)} detail={def.detail(r.stats)} />)}</Group>
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}

function Leader({ row, label, value, detail }: { row: RankedRow; label: string; value: string; detail: string }) {
  const { c } = useTheme();
  const { member, playerOf, cardOf, career } = useLeagueData();
  const id = row.stats.member_id;
  const m = member(id);
  if (!m) return null;
  return (
    <Pressable testID="rank-1" accessibilityRole="button" accessibilityLabel={`Primo: ${m.name}, ${label} ${value}`} onPress={() => router.push(`/player/${id}`)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 20, padding: 18, borderRadius: radius.surface, backgroundColor: c.surface }, pressed && { opacity: 0.8 }]}>
      <PlayerCard compact player={playerOf(m)} stats={career.get(id)} card={cardOf(id)} width={124} />
      <View style={{ flex: 1 }}>
        <Num bold size={76} numberOfLines={1} style={{ marginBottom: -26 }}>{value}</Num>
        <Text v="heading" numberOfLines={1}>{m.name}</Text>
        <Text v="small" tone="dim">{detail}</Text>
      </View>
    </Pressable>
  );
}

/** Piu' primi insieme: nessuno sta sopra gli altri. */
function Tied({ rows, label, value }: { rows: RankedRow[]; label: string; value: string }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  return (
    <View testID="rank-1" style={{ padding: 18, gap: 12, borderRadius: radius.surface, backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Num bold size={62}>{value}</Num>
        <View style={{ flex: 1 }}>
          <Text v="heading">Primi a pari merito</Text>
          <Text v="small" tone="dim">{label}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {rows.map((r) => (
          <Pressable key={r.stats.member_id} accessibilityRole="button" accessibilityLabel={`${name(r.stats.member_id)}, primo a pari merito con ${value}`} onPress={() => router.push(`/player/${r.stats.member_id}`)} style={({ pressed }) => [{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 52, paddingRight: 8 }, pressed && { opacity: 0.6 }]}>
            <Avatar member={member(r.stats.member_id)} size={38} />
            <Text v="strong" numberOfLines={1} style={{ flex: 1 }}>{name(r.stats.member_id)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Line({ row, value, detail }: { row: RankedRow; value: string; detail: string }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const { me } = useCurrentLeague();
  const id = row.stats.member_id;
  const mine = id === me.id;
  return (
    <Pressable
      testID={`rank-${row.position ?? 'out'}`}
      accessibilityRole="button"
      accessibilityLabel={`${row.position ? `${row.position}°, ` : ''}${name(id)}, ${value}. ${detail}`}
      onPress={() => router.push(`/player/${id}`)}
      android_ripple={{ color: c.chalk }}
      style={({ pressed }) => [styles.line, pressed && { backgroundColor: c.raised }]}>
      <Num size={21} center color={mine ? c.text : c.faint} style={{ width: 26 }}>{row.position ?? '–'}</Num>
      <Avatar member={member(id)} size={40} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text v="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{name(id)}</Text>
          {mine && <You />}
        </View>
        <Text v="small" tone="dim" numberOfLines={1}>{detail}</Text>
      </View>
      <Num size={29}>{value}</Num>
    </Pressable>
  );
}

const styles = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10, minHeight: 62 } });
