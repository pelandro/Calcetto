import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { PlayerCard } from '@/components/card/PlayerCard';
import { statsQuery } from '@/data/queries';
import { rank, RANKING_GROUPS, RANKINGS, type RankedRow, type RankingKey } from '@/domain/rankings';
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
  const [picked, setKey] = useState<RankingKey | null>(null);
  const [scope, setScope] = useState<string>('season');
  const seasonId = scope === 'career' ? null : scope === 'season' ? (season?.id ?? null) : scope;
  const stats = useQuery({ ...statsQuery(league.id, seasonId), enabled: scope === 'career' || !!seasonId });
  const { data } = stats;
  // si apre su una classifica che ha qualcosa da dire: senza voti, i gol; senza gol, le presenze
  const key: RankingKey = picked ?? (!data || data.some((s) => s.rated > 0) ? 'overall' : data.some((s) => s.goals > 0) ? 'goals' : 'played');
  const def = RANKINGS.find((r) => r.key === key)!;
  const rows = rank(data ?? [], def, league.ranking_min_matches);
  const official = rows.filter((r) => r.position !== null);
  // a pari merito il primo posto e' di tutti
  const leaders = official.filter((r) => r.position === 1);
  const short = rows.filter((r) => r.position === null);
  // con un primo solo e almeno tre in classifica c'e' il podio; chi resta sta nell'elenco
  const podium = leaders.length === 1 && official.length >= 3;
  const rest = official.slice(podium ? 3 : leaders.length);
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
        {/* prima la famiglia, poi la classifica: nove in fila non si trovano */}
        <Segmented value={def.group} onChange={(g) => setKey(RANKINGS.find((r) => r.group === g)!.key)} options={RANKING_GROUPS} />
        <Chips key={def.group} value={key} onChange={setKey} options={RANKINGS.filter((r) => r.group === def.group).map((r) => ({ value: r.key, label: r.label }))} />
      </View>
      {!data ? (
        <Loading of={[...essential, stats]}><Skeleton height={220} /><Skeleton height={300} /></Loading>
      ) : rows.length === 0 ? (
        <Empty icon="trophy" title="Ancora nessuno in classifica" body={def.group === 'votes' ? 'Questa si riempie con le pagelle. Gol e presenze si contano anche senza voti.' : 'Si riempie da sola con i risultati delle partite.'} />
      ) : (
        // cambiando classifica ognuno scivola al posto nuovo; all'apertura tutto e' gia' fermo
        <LayoutAnimationConfig skipEntering>
          {podium && <Podium rows={official.slice(0, 3)} def={def} />}
          {!podium && leaders.length === 1 && <Leader row={leaders[0]} label={def.label} value={def.format(leaders[0].value)} detail={def.detail(leaders[0].stats)} />}
          {leaders.length > 1 && <Tied rows={leaders} label={def.label} value={def.format(leaders[0].value)} />}
          {rest.length > 0 && <Group>{rest.map((r) => <Line key={r.stats.member_id} row={r} value={def.format(r.value)} detail={def.detail(r.stats)} />)}</Group>}
          {short.length > 0 && (
            <Section title="Fuori classifica" gap={10}>
              <Text v="small" tone="dim">Servono almeno {league.ranking_min_matches} partite votate{scope === 'career' ? '' : ' in questa stagione'}.</Text>
              <Group>{short.map((r) => <Line key={r.stats.member_id} row={r} value={def.format(r.value)} detail={def.detail(r.stats)} />)}</Group>
            </Section>
          )}
        </LayoutAnimationConfig>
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

/** I primi tre con la loro carta: al centro e piu' in alto il primo, ai lati il secondo e il terzo. */
function Podium({ rows, def }: { rows: RankedRow[]; def: (typeof RANKINGS)[number] }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { member, playerOf, cardOf, career, name } = useLeagueData();
  const { me } = useCurrentLeague();
  // spazio dentro la superficie, meno le due fessure: il primo vale un quarto in piu' degli altri
  const inner = Math.min(width, 640) - 40 - 28 - 16;
  const side = Math.floor(inner / 3.25);
  const places = [
    { row: rows[1], w: side, step: 62, size: 27 },
    { row: rows[0], w: Math.floor(inner - side * 2), step: 88, size: 38 },
    { row: rows[2], w: side, step: 46, size: 27 },
  ];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 14, paddingBottom: 0, borderRadius: radius.surface, backgroundColor: c.surface }}>
      {places.map(({ row, w, step, size }) => {
        const id = row.stats.member_id;
        const m = member(id);
        if (!m) return null;
        const first = row.position === 1;
        const value = def.format(row.value);
        return (
          <Animated.View key={id} layout={LinearTransition.duration(320)} entering={FadeIn.duration(220)} style={{ width: w }}>
            <Pressable
              testID={`rank-${row.position}`}
              accessibilityRole="button"
              accessibilityLabel={`${row.position}°, ${name(id)}, ${def.label} ${value}. ${def.detail(row.stats)}`}
              onPress={() => router.push(`/player/${id}`)}
              style={({ pressed }) => [{ alignItems: 'center', gap: 6 }, pressed && { opacity: 0.75 }]}>
              <PlayerCard compact player={playerOf(m)} stats={career.get(id)} card={cardOf(id)} width={w} />
              <View style={{ alignSelf: 'stretch', minHeight: step, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 2, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: first ? c.highlight : c.raised }}>
                <Num bold size={size} color={first ? c.onHighlight : c.text}>{value}</Num>
                <Text v="tiny" tone={first ? 'onHighlight' : 'dim'}>{row.position}° posto</Text>
                {id === me.id && <You />}
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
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
    <Animated.View layout={LinearTransition.duration(280)} entering={FadeIn.duration(220)}>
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10, minHeight: 62 } });
