import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { PlayerCard } from '@/components/card/PlayerCard';
import { historyQuery } from '@/data/queries';
import { roundOverall } from '@/domain/cards';
import { headToHead } from '@/domain/explain';
import type { Stats } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Chip } from '@/ui/controls';
import { Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const LINES: { label: string; value: (s: Stats) => number | null; show: (v: number) => string }[] = [
  { label: 'Overall', value: (s) => s.overall && roundOverall(s.overall), show: String },
  { label: 'Media voto', value: (s) => s.avg_rating, show: (v) => fmtFixed(v) },
  { label: 'Forma', value: (s) => s.form_avg, show: (v) => fmtFixed(v) },
  { label: 'Presenze', value: (s) => s.played, show: String },
  { label: 'Vittorie', value: (s) => (s.played ? Math.round((100 * s.wins) / s.played) : null), show: (v) => `${v}%` },
  { label: 'Gol', value: (s) => s.goals, show: String },
  { label: 'Assist', value: (s) => s.assists, show: String },
  { label: 'MVP', value: (s) => s.mvps, show: String },
];

export default function Compare() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ a: string; b: string }>();
  const { league } = useCurrentLeague();
  const { member, active, career, cardOf, playerOf, name } = useLeagueData();
  const [a, setA] = useState(params.a);
  const [b, setB] = useState(params.b);
  const [side, setSide] = useState<'a' | 'b' | null>(null);
  const ha = useQuery(historyQuery(league.id, a)).data;
  const hb = useQuery(historyQuery(league.id, b)).data;
  const h2h = ha && hb ? headToHead(ha, hb) : null;
  const sa = career.get(a);
  const sb = career.get(b);
  const w = Math.min(170, (Math.min(width, 640) - 56) / 2);
  const record = (r: { V: number; N: number; P: number }) => `${r.V} vinte, ${r.N} pari, ${r.P} perse`;
  const total = (r: { V: number; N: number; P: number }) => r.V + r.N + r.P;

  const column = (id: string, which: 'a' | 'b') => {
    const m = member(id);
    return (
      <View style={{ gap: 10, alignItems: 'center' }}>
        {m && <PlayerCard compact player={playerOf(m)} stats={career.get(id)} card={cardOf(id)} width={w} />}
        <Chip label="Cambia" on={side === which} onPress={() => setSide(side === which ? null : which)} />
      </View>
    );
  };

  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{column(a, 'a')}{column(b, 'b')}</View>
        {side && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {active.filter((m) => m.id !== a && m.id !== b).map((m) => <Chip key={m.id} label={m.name} on={false} onPress={() => { (side === 'a' ? setA : setB)(m.id); setSide(null); }} />)}
          </ScrollView>
        )}
      </View>
      <View>
        {LINES.map((l, i) => {
          const va = sa ? l.value(sa) : null;
          const vb = sb ? l.value(sb) : null;
          const win = va !== null && vb !== null && va !== vb ? (va > vb ? 'a' : 'b') : null;
          return (
            <View key={l.label} accessible accessibilityLabel={`${l.label}: ${name(a)} ${va === null ? 'nessun dato' : l.show(va)}, ${name(b)} ${vb === null ? 'nessun dato' : l.show(vb)}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: i ? 1 : 0, borderTopColor: c.chalk }}>
              <Text v="heading" tabular tone={win === 'a' ? 'accentInk' : 'text'} style={{ flex: 1 }}>{va === null ? '–' : l.show(va)}</Text>
              <Text v="small" tone="dim">{l.label}</Text>
              <Text v="heading" tabular tone={win === 'b' ? 'accentInk' : 'text'} style={{ flex: 1, textAlign: 'right' }}>{vb === null ? '–' : l.show(vb)}</Text>
            </View>
          );
        })}
      </View>
      {h2h && total(h2h.together) + total(h2h.against) > 0 && (
        <Section title="Quando ci sono tutti e due">
          <View style={{ gap: 12 }}>
            <Line title={`Insieme ${total(h2h.together)} volte`} body={total(h2h.together) ? record(h2h.together) : 'Mai nella stessa squadra.'} />
            <Line title={`Contro ${total(h2h.against)} volte`} body={total(h2h.against) ? `Per ${name(a)}: ${record(h2h.against)}` : 'Mai avversari.'} />
            {h2h.betterA + h2h.betterB > 0 && <Line title="Chi ha preso il voto più alto" body={`${name(a)} ${h2h.betterA}, ${name(b)} ${h2h.betterB}`} />}
          </View>
        </Section>
      )}
    </Screen>
  );
}

const Line = ({ title, body }: { title: string; body: string }) => <View><Text v="strong">{title}</Text><Text tone="dim">{body}</Text></View>;
