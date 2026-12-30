import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { HistoryEntry } from '@/domain/types';
import { shownOverall } from '@/domain/xp';
import { fmtShort, fmtVote } from '@/lib/format';
import { useTheme } from '@/theme';
import { useOnScreen } from '@/ui/motion';
import { Text } from '@/ui/Text';

const H = 168;
const PAD = { top: 14, bottom: 12, left: 30, right: 12 };

/**
 * Voto partita per partita (punti) e livello che ne risulta (linea: Overall / 10).
 * Stessa scala, un solo asse. Si tocca un punto per leggere la partita.
 */
export function RatingChart({ history, onOpen }: { history: HistoryEntry[]; onOpen?: (matchId: string) => void }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const data = useMemo(() => history.filter((h) => h.rating !== null && h.overall_after !== null).slice(-30), [history]);
  const [picked, setPicked] = useState<number | null>(null);
  const index = Math.min(picked ?? data.length - 1, data.length - 1);
  const selected = data[index];
  // la linea si disegna da sinistra a destra la prima volta che la si vede
  const plot = useRef<ComponentRef<typeof View>>(null);
  const seen = useOnScreen(plot);
  const drawn = useSharedValue(0);
  useEffect(() => { if (seen) drawn.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }); }, [seen, drawn]);
  const reveal = useAnimatedStyle(() => ({ width: drawn.value * w }));
  if (data.length < 2) return null;

  const values = data.flatMap((h) => [h.rating!, h.overall_after! / 10]);
  const lo = Math.max(4, Math.floor(Math.min(...values) - 0.2));
  const hi = Math.min(10, Math.ceil(Math.max(...values) + 0.2));
  const x = (i: number) => PAD.left + (i * (w - PAD.left - PAD.right)) / (data.length - 1);
  const y = (v: number) => PAD.top + ((hi - v) * (H - PAD.top - PAD.bottom)) / (hi - lo);
  const path = data.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.overall_after! / 10).toFixed(1)}`).join('');
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

  return (
    <View style={{ gap: 10 }} accessibilityLabel={`Andamento dei voti nelle ultime ${data.length} partite votate`}>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        disabled={!onOpen}
        onPress={() => onOpen?.(selected.match_id)}
        style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
        <Text v="strong">{fmtShort(selected.starts_at)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.faint }} />
          <Text v="small" tone="dim">Voto <Text v="smallStrong">{fmtVote(selected.rating!)}</Text></Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: c.accentInk }} />
          <Text v="small" tone="dim">Overall <Text v="smallStrong">{shownOverall(selected.overall_after!)}</Text></Text>
        </View>
      </Pressable>
      <View
        ref={plot}
        // senza, su Android la vista puo' essere appiattita e non si fa misurare
        collapsable={false}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        style={{ height: H }}>
        {w > 0 && (
          <Animated.View style={[{ height: H, overflow: 'hidden', pointerEvents: 'none' }, reveal]}>
          <Svg width={w} height={H} style={{ pointerEvents: 'none' }}>
            {ticks.map((t) => (
              <Line key={t} x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={c.track} strokeWidth={1.5} strokeDasharray="0.1 9" strokeLinecap="round" />
            ))}
            <Line x1={x(index)} x2={x(index)} y1={PAD.top} y2={H - PAD.bottom} stroke={c.chalkStrong} strokeWidth={1} />
            <Defs><LinearGradient id="area" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.accentInk} stopOpacity={0.2} /><Stop offset="1" stopColor={c.accentInk} stopOpacity={0} /></LinearGradient></Defs>
            <Path d={`${path}V${H - PAD.bottom}H${PAD.left}Z`} fill="url(#area)" />
            <Path d={path} stroke={c.accentInk} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {data.map((h, i) => (
              <G key={h.match_id}>
                {i === index && <Circle cx={x(i)} cy={y(h.overall_after! / 10)} r={11} fill={c.accentInk} opacity={0.22} />}
                {i === index && <Circle cx={x(i)} cy={y(h.overall_after! / 10)} r={6} fill={c.accentInk} stroke={c.surface} strokeWidth={2} />}
                <Circle cx={x(i)} cy={y(h.rating!)} r={i === index ? 6 : 4.5} fill={i === index ? c.text : c.faint} stroke={c.surface} strokeWidth={2} />
              </G>
            ))}
            <Rect width={w} height={H} fill="transparent" />
          </Svg>
          </Animated.View>
        )}
        {ticks.map((t) => (
          <Text key={t} v="tiny" tone="faint" allowFontScaling={false} style={{ position: 'absolute', left: 0, top: y(t) - 8, pointerEvents: 'none' }}>{t}</Text>
        ))}
      </View>
    </View>
  );

  function pick(px: number) {
    const i = Math.round(((px - PAD.left) / (w - PAD.left - PAD.right)) * (data.length - 1));
    setPicked(Math.min(data.length - 1, Math.max(0, i)));
  }
}
