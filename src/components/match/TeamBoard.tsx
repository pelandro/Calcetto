import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { ROLE_NAME, roleOrder, ROLES } from '@/domain/roles';
import type { Role, Side } from '@/domain/types';
import { tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { font, radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { TeamDot } from './Score';

interface Props {
  sides: Record<string, Side>;
  roles: Record<string, Role>;
  /** Chi puo' essere schierato ma non e' in nessuna squadra. */
  bench: string[];
  benchTitle: string;
  names: Record<Side, string>;
  onName?: (s: Side, v: string) => void;
  onSide: (id: string, s: Side | null) => void;
  onRole: (id: string, r: Role) => void;
}

/** Due squadre a fianco. Un tocco sul giocatore lo manda dall'altra parte, uno sul ruolo lo cambia. */
export function TeamBoard({ sides, roles, bench, benchTitle, names, onName, onSide, onRole }: Props) {
  const { c } = useTheme();
  const { member, name } = useLeagueData();
  const idsOf = (s: Side) => Object.keys(sides).filter((id) => sides[id] === s).sort((a, b) => roleOrder(roles[a]) - roleOrder(roles[b]) || name(a).localeCompare(name(b), 'it'));
  const smaller = (): Side => (idsOf('A').length <= idsOf('B').length ? 'A' : 'B');

  const column = (s: Side) => (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={[styles.head, { backgroundColor: c.surface }]}>
        <TeamDot side={s} />
        <TextInput
          accessibilityLabel={`Nome della squadra ${s === 'A' ? '1' : '2'}`}
          value={names[s]}
          editable={!!onName}
          onChangeText={(v) => onName?.(s, v)}
          maxLength={20}
          maxFontSizeMultiplier={1.2}
          selectionColor={c.accentInk}
          style={{ flex: 1, minWidth: 0, fontFamily: font.displayBold, fontSize: 19, color: c.text, paddingVertical: 8 }}
        />
        <Text v="label" tone="faint" tabular>{idsOf(s).length}</Text>
      </View>
      {idsOf(s).map((id) => (
        <Animated.View key={id} layout={LinearTransition.duration(180)}>
          <View style={[styles.tile, { backgroundColor: c.surface }]}>
            <Pressable
              testID={`move-${name(id)}`}
              accessibilityRole="button"
              accessibilityLabel={`${name(id)}, ${names[s]}. Sposta nell'altra squadra`}
              onPress={() => { tick(); onSide(id, s === 'A' ? 'B' : 'A'); }}
              style={({ pressed }) => [styles.person, pressed && { opacity: 0.5 }]}>
              <Avatar member={member(id)} size={34} />
              <Text v="smallStrong" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flex: 1 }}>{name(id)}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Pressable
                testID={`cycle-${name(id)}`}
                accessibilityRole="button"
                accessibilityLabel={`Ruolo di ${name(id)}: ${ROLE_NAME[roles[id]]}. Cambia`}
                hitSlop={{ top: 4, bottom: 8, left: 8, right: 8 }}
                onPress={() => { tick(); onRole(id, ROLES[(ROLES.indexOf(roles[id]) + 1) % ROLES.length]); }}
                style={({ pressed }) => [styles.role, { backgroundColor: c.raised }, pressed && { opacity: 0.5 }]}>
                <Text v="tiny" allowFontScaling={false}>{roles[id]}</Text>
              </Pressable>
              <Pressable
                testID={`remove-${name(id)}`}
                accessibilityRole="button"
                accessibilityLabel={`Togli ${name(id)}`}
                hitSlop={{ top: 4, bottom: 8, left: 8, right: 8 }}
                onPress={() => { tick(); onSide(id, null); }}
                style={({ pressed }) => [styles.role, pressed && { opacity: 0.5 }]}>
                <Icon name="close" size={16} color={c.faint} />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      ))}
    </View>
  );

  return (
    <View style={{ gap: 22 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>{column('A')}{column('B')}</View>
      {bench.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text v="label">{benchTitle}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {bench.map((id) => (
              <Pressable
                key={id}
                testID={`add-${name(id)}`}
                accessibilityRole="button"
                accessibilityLabel={`Aggiungi ${name(id)}`}
                onPress={() => { tick(); onSide(id, smaller()); }}
                style={({ pressed }) => [styles.bench, { borderColor: c.chalkStrong }, pressed && { opacity: 0.5 }]}>
                <Avatar member={member(id)} size={26} />
                <Text v="smallStrong">{name(id)}</Text>
                <Icon name="plus" size={16} color={c.accentInk} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.control, minHeight: 48 },
  tile: { borderRadius: radius.control, padding: 10, gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  role: { minWidth: 42, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bench: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 24, paddingLeft: 7, paddingRight: 12, minHeight: 44 },
});
