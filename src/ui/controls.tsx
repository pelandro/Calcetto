import { Platform, Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { tick } from '@/lib/haptics';
import { radius, useTheme } from '@/theme';
import { IconButton } from './Button';
import { Icon, type IconName } from './icons';
import { Num } from './Num';
import { Text } from './Text';

export interface Option<T extends string> { value: T; label: string; testID?: string }

/** Scelta fra poche voci sempre visibili. */
export function Segmented<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  const { c } = useTheme();
  // sugli schermi stretti ogni voce prende lo spazio della sua scritta
  const narrow = useWindowDimensions().width < 360;
  return (
    <View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: c.well }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={o.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              tick();
              onChange(o.value);
            }}
            style={[styles.segment, narrow && { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' }, on && [styles.thumb, { backgroundColor: c.thumb }]]}>
            <Text v="smallStrong" tone={on ? 'text' : 'dim'} numberOfLines={1} maxFontSizeMultiplier={1.2}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Scelta fra molte voci, su una riga che scorre. */
export function Chips<T extends string>({ options, value, onChange, bleed = 20 }: { options: Option<T>[]; value: T; onChange: (v: T) => void; bleed?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -bleed }} contentContainerStyle={{ paddingHorizontal: bleed, gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} testID={`chip-${o.value}`} label={o.label} on={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

export function Chip({ label, on, onPress, icon, testID, filled }: {
  label: string; on: boolean; onPress: () => void; icon?: IconName; testID?: string;
  /** Dentro una superficie: fondo piu' scuro e bordi stretti, per stare in fila. */
  filled?: boolean;
}) {
  const { c } = useTheme();
  const ink = on ? c.onAccent : c.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        tick();
        onPress();
      }}
      style={({ pressed }) => [styles.chip, { backgroundColor: on ? c.accent : filled ? c.raised : c.surface }, filled && { paddingHorizontal: 4 }, pressed && { opacity: 0.7 }]}>
      {icon && <Icon name={icon} size={16} color={ink} />}
      <Text v="smallStrong" style={{ color: ink }}>{label}</Text>
    </Pressable>
  );
}

export function Stepper({ value, onChange, min, max, label, format = String, step = 1, testID }: {
  value: number; onChange: (v: number) => void; min: number; max: number; label: string; format?: (v: number) => string; step?: number;
  /** Quello del tasto che aumenta; l'altro finisce in -less. */
  testID?: string;
}) {
  const set = (v: number) => {
    tick();
    onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={styles.stepper}>
      <IconButton testID={testID && `${testID}-less`} icon="minus" label={`Meno, ${label}`} filled disabled={value <= min} onPress={() => set(value - step)} />
      <Num size={28} center style={{ minWidth: 44 }}>{format(value)}</Num>
      <IconButton testID={testID} icon="plus" label={`Più, ${label}`} filled disabled={value >= max} onPress={() => set(value + step)} />
    </View>
  );
}

export function ToggleRow({ title, subtitle, value, onChange }: { title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text v="strong">{title}</Text>
        {subtitle && <Text v="small" tone="dim">{subtitle}</Text>}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={(v) => {
          tick();
          onChange(v);
        }}
        trackColor={{ true: c.primary, false: c.track }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={c.track}
        {...(Platform.OS === 'web' && { activeThumbColor: '#FFFFFF' })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  thumb: { boxShadow: '0 1px 4px rgba(10, 16, 30, 0.14)' },
  chip: { minHeight: 40, paddingHorizontal: 15, borderRadius: 20, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 18, paddingVertical: 10 },
});
