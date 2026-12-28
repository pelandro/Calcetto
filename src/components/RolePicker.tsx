import { Pressable, StyleSheet, View } from 'react-native';
import { ROLE_NAME, ROLES } from '@/domain/roles';
import type { Role } from '@/domain/types';
import { tick } from '@/lib/haptics';
import { radius, useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** Cinque ruoli, nell'ordine in cui stanno in campo. Ritoccare quello scelto lo toglie, se e' facoltativo. */
export function RolePicker({ value, onChange, optional, exclude }: {
  value: Role | null; onChange: (r: Role | null) => void; optional?: boolean; exclude?: Role | null;
}) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {ROLES.map((r) => {
          const on = r === value;
          const off = r === exclude;
          return (
            <Pressable
              key={r}
              testID={`role-${r}${optional ? '-2' : ''}`}
              accessibilityRole="radio"
              accessibilityLabel={ROLE_NAME[r]}
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => {
                tick();
                onChange(on && optional ? null : r);
              }}
              style={({ pressed }) => [styles.role, { backgroundColor: on ? c.primary : c.surface }, (off || pressed) && { opacity: 0.4 }]}>
              <Text v="label" maxFontSizeMultiplier={1.15} style={{ color: on ? c.onPrimary : c.text }}>{r}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text v="small" tone="dim">{value ? ROLE_NAME[value] : optional ? 'Nessuno' : 'Scegli dove giochi di solito'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ role: { flex: 1, minHeight: 52, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' } });
