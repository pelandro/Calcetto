import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import type { Member } from '@/domain/types';
import { VOTE_MAX, VOTE_MIN, VOTE_SCALE, VOTE_STEP, voteAt, voteWord } from '@/domain/votes';
import { fmtFixed } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme, voteColor } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { usePop } from '@/ui/motion';
import { Num } from '@/ui/Num';
import { Text } from '@/ui/Text';

/**
 * Un compagno, un gesto: si tocca o si trascina sulla barra e il voto scatta di mezzo in mezzo.
 * Parte vuota di proposito: nessun voto predefinito che finisca inviato per distrazione.
 */
export const VoteRail = memo(function VoteRail({ member, detail, value, onChange }: {
  member: Member; detail: string; value: number | undefined; onChange: (id: string, v: number) => void;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const last = useSharedValue(-1);
  const color = value === undefined ? c.faint : voteColor(value, c);
  const still = useReducedMotion();
  // il numero da' un colpetto a ogni scatto
  const pop = usePop(value, 1.18);

  const set = (v: number) => {
    if (v === value) return;
    tick();
    onChange(member.id, v);
  };
  const track = (x: number) => {
    'worklet';
    if (!width) return;
    const v = voteAt((x - PAD) / (width - PAD * 2));
    if (v === last.value) return;
    last.value = v;
    scheduleOnRN(set, v);
  };
  const reset = () => {
    'worklet';
    last.value = -1;
  };
  // orizzontale = voto, verticale = scorrere la lista
  const pan = Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-10, 10]).onUpdate((e) => track(e.x)).onFinalize(reset);
  const tap = Gesture.Tap().maxDuration(600).onEnd((e) => { track(e.x); reset(); });

  return (
    <View
      testID={`vote-${member.name}`}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Voto a ${member.name}`}
      accessibilityValue={{ text: value === undefined ? 'nessun voto' : `${fmtFixed(value, 1)}, ${voteWord(value)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const step = e.nativeEvent.actionName === 'increment' ? VOTE_STEP : -VOTE_STEP;
        set(value === undefined ? 6 : Math.min(VOTE_MAX, Math.max(VOTE_MIN, value + step)));
      }}
      style={{ gap: 2 }}>
      <View style={styles.head}>
        <Avatar member={member} size={42} />
        <View style={{ flex: 1 }}>
          <Text v="label" numberOfLines={1}>{member.name}</Text>
          <Text v="small" tone="dim" numberOfLines={1}>{value === undefined ? detail : voteWord(value)}</Text>
        </View>
        <Animated.View style={pop}>
          <Num bold size={40} color={color} style={{ minWidth: 66, textAlign: 'right' }}>{value === undefined ? '–' : value === 10 ? '10' : fmtFixed(value, 1)}</Num>
        </Animated.View>
      </View>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View testID={`rail-${member.name}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.rail}>
          {VOTE_SCALE.map((v) => {
            const on = value !== undefined && v <= value;
            const whole = Number.isInteger(v);
            return (
              <View key={v} style={styles.stop}>
                <Animated.View style={{ width: 7, borderRadius: 3.5, height: v === value ? 34 : whole ? 22 : 13, backgroundColor: on ? color : c.track, transitionProperty: ['height', 'backgroundColor'], transitionDuration: still ? 0 : 130 }} />
              </View>
            );
          })}
        </View>
      </GestureDetector>
      <View style={styles.marks} importantForAccessibility="no-hide-descendants">
        {[4, 5, 6, 7, 8, 9, 10].map((n) => <Text key={n} v="tiny" tone="faint" center allowFontScaling={false} style={{ width: 24 }}>{n}</Text>)}
      </View>
    </View>
  );
});

const PAD = 12;
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rail: { flexDirection: 'row', height: 48, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD - 3.5 },
  stop: { alignItems: 'center', justifyContent: 'center' },
  marks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -6 },
});
