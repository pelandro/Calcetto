import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { Attendance } from '@/data/hooks';
import { pitchSpots } from '@/domain/pitch';
import type { Match } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { font, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';
import { TeamDot } from './Score';

const W = 326;
const H = 214;
const IN = 11;
const LINE = { fill: 'none', stroke: '#FFFFFF', strokeOpacity: 0.5, strokeWidth: 2 } as const;
/** Area di porta del calcetto: due quarti di cerchio uniti da un tratto dritto. */
const area = (x: number, s: 1 | -1) => `M${x} 14.500A64 64 0 0 ${s > 0 ? 1 : 0} ${x + 64 * s} 79V135A64 64 0 0 ${s > 0 ? 1 : 0} ${x} 199.500`;

/** Il campo visto dall'alto: un posto per ogni giocatore, con chi c'e', chi e' in forse e quanti ne mancano. */
export function Pitch({ match, who }: { match: Match; who: Attendance }) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const [w, setW] = useState(0);
  const h = (w * H) / W;
  const spots = pitchSpots(who.squad.map((r) => ({ id: r.member_id, role: member(r.member_id)?.primary_role ?? 'JOL', team: r.team })), who.maybe.length, match.max_players);
  const size = (match.max_players <= 14 ? 38 : match.max_players <= 22 ? 31 : 25) * Math.min(1.3, w / W);
  const teams = who.squad.some((r) => r.team);

  return (
    <View style={{ gap: 8 }}>
      <View
        accessible
        accessibilityLabel={who.squad.length ? `Ci sono ${who.squad.map((r) => name(r.member_id)).join(', ')}` : 'Non ha ancora confermato nessuno'}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={styles.pitch}>
        {w > 0 && (
          <>
            <Svg width={w} height={h} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
              {[0, 1, 2, 3, 4, 5].map((i) => <Rect key={i} x={(i * W) / 6} width={W / 12} height={H} fill="#1D46D8" />)}
              <G {...LINE}>
                <Rect x={IN} y={IN} width={W - IN * 2} height={H - IN * 2} rx={3} />
                <Path d={`M${W / 2} ${IN}V${H - IN}`} />
                <Circle cx={W / 2} cy={H / 2} r={36} />
                <Path d={area(IN, 1)} />
                <Path d={area(W - IN, -1)} />
              </G>
            </Svg>
            {spots.map((s, i) => (
              <View key={s.id ?? `posto-${i}`} style={[styles.spot, { width: size, height: size, borderRadius: size / 2, left: s.x * w - size / 2, top: s.y * h - size / 2 }, s.state === 'maybe' ? { borderWidth: 2, borderColor: c.accent } : s.state === 'free' ? styles.free : null]}>
                {s.state === 'going' && <View style={[styles.face, { borderRadius: size }]}><Avatar member={member(s.id!)} size={size - 4} /></View>}
                {s.state === 'maybe' && <Text allowFontScaling={false} style={{ fontFamily: font.semibold, fontSize: size * 0.44, lineHeight: size * 0.6, color: c.accent }}>?</Text>}
              </View>
            ))}
          </>
        )}
      </View>
      {teams && (
        <View style={styles.teams}>
          <View style={styles.team}><TeamDot side="A" /><Text v="small" numberOfLines={1} style={{ flexShrink: 1 }}>{match.team_a_name}</Text></View>
          <View style={[styles.team, { justifyContent: 'flex-end' }]}><Text v="small" numberOfLines={1} style={{ flexShrink: 1 }}>{match.team_b_name}</Text><TeamDot side="B" /></View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pitch: { width: '100%', aspectRatio: W / H, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2350EB' },
  spot: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D46D8' },
  face: { borderWidth: 2, borderColor: '#FFFFFF' },
  free: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255, 255, 255, 0.8)' },
  teams: { flexDirection: 'row', gap: 16, paddingHorizontal: 8 },
  team: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
});
