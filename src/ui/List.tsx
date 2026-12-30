import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, useTheme } from '@/theme';
import { Icon, type IconName } from './icons';
import { Text } from './Text';

/** Sezione con titolo e, a destra, un'eventuale azione o informazione. */
export function Section({ title, right, children, gap = 12, card }: {
  title?: string; right?: ReactNode; children: ReactNode; gap?: number;
  /** Titolo e contenuto dentro la stessa superficie: grafici e numeri. Le liste hanno gia' la loro. */
  card?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={[{ gap }, card && [styles.card, { backgroundColor: c.surface }]]}>
      {title && (
        <View style={styles.sectionHead}>
          <Text v="heading" style={{ flex: 1 }}>{title}</Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

/** Gruppo di righe su una superficie, separate da una linea di gesso. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.group, { backgroundColor: c.surface }, style]}>
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 && <View style={{ height: StyleSheet.hairlineWidth, marginLeft: 18, backgroundColor: c.chalk }} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  left?: ReactNode;
  right?: ReactNode;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  chevron?: boolean;
  titleLines?: number;
  subtitleLines?: number;
  /** Voce di una scelta: dice anche a chi non vede quale e' attiva. */
  selected?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}

export function Row({ title, subtitle, icon, left, right, value, onPress, danger, titleLines = 2, subtitleLines = 2, chevron = !!onPress && !right, selected, testID, accessibilityLabel }: RowProps) {
  const { c } = useTheme();
  const body = (
    <>
      {left ?? (icon && <Icon name={icon} size={20} color={danger ? c.danger : c.dim} />)}
      <View style={{ flex: 1 }}>
        <Text v="strong" tone={danger ? 'danger' : 'text'} numberOfLines={titleLines}>{title}</Text>
        {subtitle && <Text v="small" tone="dim" numberOfLines={subtitleLines}>{subtitle}</Text>}
      </View>
      {value && <Text v="body" tone="dim">{value}</Text>}
      {right}
      {chevron && <Icon name="right" size={18} color={c.faint} />}
    </>
  );
  if (!onPress) return <View testID={testID} style={styles.row}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ')}
      onPress={onPress}
      android_ripple={{ color: c.chalk }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.raised }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  card: { borderRadius: radius.surface, padding: 20 },
  group: { borderRadius: radius.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 60, paddingHorizontal: 18, paddingVertical: 10 },
});
