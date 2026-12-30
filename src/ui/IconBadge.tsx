import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Icon, type IconName } from './icons';

/** Un'icona dentro un tondo colorato: a sinistra di una riga, dice di cosa si tratta prima di leggerla. */
export function IconBadge({ name, fill, ink, dot, size = 38 }: { name: IconName; fill?: string; ink?: string; dot?: boolean; size?: number }) {
  const { c } = useTheme();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: fill ?? c.raised }}>
      <Icon name={name} size={size * 0.5} color={ink ?? c.accentInk} />
      {dot && <View style={{ position: 'absolute', top: -1, right: -1, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c.surface, backgroundColor: c.warm }} />}
    </View>
  );
}
