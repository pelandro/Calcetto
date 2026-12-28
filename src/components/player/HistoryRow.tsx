import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { outcome, OUTCOME_NAME } from '@/domain/explain';
import type { HistoryEntry } from '@/domain/types';
import { fmtAvg, fmtFixed, fmtShort } from '@/lib/format';
import { font, useTheme, voteColor } from '@/theme';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';

export function HistoryRow({ h }: { h: HistoryEntry }) {
  const { c } = useTheme();
  const o = outcome(h);
  const own = h.team === 'A' ? h.score_a : h.score_b;
  const theirs = h.team === 'A' ? h.score_b : h.score_a;
  const did = [h.played_role, h.goals ? `${h.goals} gol` : '', h.assists ? `${h.assists} assist` : ''].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fmtShort(h.starts_at)}, ${OUTCOME_NAME[o]} ${own} a ${theirs}. ${did}. ${h.rating !== null ? `Voto ${fmtAvg(h.rating)}` : 'Senza voto'}`}
      onPress={() => router.push(`/match/${h.match_id}`)}
      android_ripple={{ color: c.chalk }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
      <View style={[styles.outcome, { backgroundColor: o === 'V' ? c.accent : c.raised }]}>
        <Text v="label" allowFontScaling={false} style={{ color: o === 'V' ? c.onAccent : o === 'P' ? c.warm : c.text }}>{o}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Text v="strong" tabular>{own}-{theirs}</Text>
          <Text v="small" tone="dim">{fmtShort(h.starts_at)}</Text>
          {h.is_mvp && <Icon name="crown" size={15} color={c.accentInk} />}
        </View>
        <Text v="small" tone="dim" numberOfLines={1}>{did}</Text>
      </View>
      {h.rating !== null ? (
        <Text tabular style={{ fontFamily: font.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: voteColor(h.rating, c) }}>{h.rating === 10 ? '10' : fmtFixed(h.rating)}</Text>
      ) : (
        <Text v="small" tone="dim">{h.status === 'voting' ? 'Si vota' : 's.v.'}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10, minHeight: 62 },
  outcome: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
