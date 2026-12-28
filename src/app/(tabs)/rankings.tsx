import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { statsQuery } from '@/data/queries';
import { rank, RANKING_GROUPS, rankingLabel, RANKINGS, type RankedRow, type RankingKey } from '@/domain/rankings';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { font, radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { You } from '@/ui/You';
import { Chips, Segmented } from '@/ui/controls';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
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
  const short = rows.filter((r) => r.position === null);
  const archived = seasons.filter((s) => s.status === 'archived');

  return (
    <Screen refresh title="Classifiche" contentStyle={{ gap: 20 }}>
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
        <Segmented value={def.group} onChange={(g) => setKey(RANKINGS.find((r) => r.group === g)!.key)} options={RANKING_GROUPS} />
        <Chips value={key} onChange={setKey} options={RANKINGS.filter((r) => r.group === def.group).map((r) => ({ value: r.key, label: rankingLabel(r, scope === 'career') }))} />
        {key === 'overall' && scope !== 'career' && <Text v="small" tone="dim">Conta solo le partite di questa stagione: può essere diverso dall&apos;Overall sulla carta.</Text>}
      </View>
      {!data ? (
        <Loading of={[...essential, stats]}><Skeleton height={220} /><Skeleton height={300} /></Loading>
      ) : rows.length === 0 ? (
        <Empty icon="trophy" title="Ancora nessuno in classifica" body="Si riempie da sola dopo la prima partita con le pagelle." />
      ) : (
        <>
          {official[0] && <Leader row={official[0]} label={rankingLabel(def, scope === 'career')} value={def.format(official[0].value)} detail={def.detail(official[0].stats)} />}
          {official.length > 1 && <Group>{official.slice(1).map((r) => <Line key={r.stats.member_id} row={r} value={def.format(r.value)} detail={def.detail(r.stats)} />)}</Group>}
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
        <Text v="hero" tabular style={{ fontSize: 64, lineHeight: 72, letterSpacing: -2 }} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
        <Text v="heading" numberOfLines={1}>{m.name}</Text>
        <Text v="small" tone="dim">{detail}</Text>
      </View>
    </Pressable>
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
      <Text v="label" tabular tone={mine ? 'text' : 'faint'} center style={{ width: 26 }}>{row.position ?? '–'}</Text>
      <Avatar member={member(id)} size={40} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text v="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{name(id)}</Text>
          {mine && <You />}
        </View>
        <Text v="small" tone="dim" numberOfLines={1}>{detail}</Text>
      </View>
      <Text tabular style={{ fontFamily: font.display, fontSize: 23, lineHeight: 30, letterSpacing: -0.4 }}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10, minHeight: 62 } });
