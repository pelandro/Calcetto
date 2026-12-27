import type { ReactNode } from 'react';
import { View } from 'react-native';
import { radius, useTheme } from '@/theme';

/** Superficie in evidenza: invito, votazione aperta, tabellini. */
export function Ticket({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.surface, borderRadius: radius.surface, padding: 22 }}>{children}</View>;
}
