import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { thud } from '@/lib/haptics';
import { radius, useTheme } from '@/theme';
import { Icon, type IconName } from './icons';
import { Text } from './Text';

interface Props {
  title: string;
  onPress: () => void;
  /** `remove`: testo rosso, per aprire un'azione che toglie qualcosa. `danger`: pieno, per confermarla. */
  kind?: 'primary' | 'secondary' | 'plain' | 'remove' | 'danger';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({ title, onPress, kind = 'primary', icon, busy, disabled, small, style, testID }: Props) {
  const { c } = useTheme();
  const bg = { primary: c.primary, secondary: c.raised, plain: 'transparent', remove: 'transparent', danger: c.dangerFill }[kind];
  const ink = { primary: c.onPrimary, secondary: c.text, plain: c.accentInk, remove: c.danger, danger: '#FFFFFF' }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={() => {
        if (kind === 'primary') thud();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        { backgroundColor: bg },
        pressed && { transform: [{ scale: 0.98 }], opacity: 0.85 },
        disabled && !busy && { opacity: 0.4 },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {icon && <Icon name={icon} size={small ? 17 : 20} color={ink} />}
          <Text v={small ? 'smallStrong' : 'strong'} numberOfLines={2} center style={{ color: ink, flexShrink: 1 }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, badge, color, filled, testID, disabled }: {
  icon: IconName; label: string; onPress: () => void; badge?: boolean; color?: string; filled?: boolean | 'surface'; testID?: string; disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, filled && { backgroundColor: filled === 'surface' ? c.surface : c.raised }, (pressed || disabled) && { opacity: 0.45 }]}>
      <Icon name={icon} size={22} color={color ?? c.text} />
      {badge && <View style={[styles.badge, { backgroundColor: c.warm, borderColor: filled ? c.surface : c.bg }]} />}
    </Pressable>
  );
}

/** Barra fissa in basso con l'azione della schermata. */
export function ActionBar({ children, bottom }: { children: ReactNode; bottom: number }) {
  const { c } = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: c.bg, paddingBottom: Math.max(bottom, 12) }]}>
      {/* il contenuto sfuma sotto la barra invece di essere tagliato da una riga */}
      <LinearGradient colors={[`${c.bg}00`, c.bg]} style={styles.fade} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 22, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  small: { minHeight: 44, paddingHorizontal: 17, gap: 7 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  bar: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
  fade: { position: 'absolute', left: 0, right: 0, top: -28, height: 28, pointerEvents: 'none' },
});
