import { Pressable } from 'react-native';
import { radius, useTheme } from '@/theme';
import { Text } from './Text';

export function PickerButton({ label, value, onPress, flex }: { label: string; value: string; onPress: () => void; flex: number }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Cambia`}
      onPress={onPress}
      style={({ pressed }) => [{ flex, minHeight: 52, borderRadius: radius.control, backgroundColor: c.surface, justifyContent: 'center', paddingHorizontal: 15 }, pressed && { opacity: 0.7 }]}>
      <Text numberOfLines={1}>{value}</Text>
    </Pressable>
  );
}
