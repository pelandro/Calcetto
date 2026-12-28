import { View } from 'react-native';
import type { Attendance } from '@/data/hooks';
import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** La tua risposta, leggibile negli elenchi senza aprire la partita. Se manca, tocca a te. */
export function AnswerPill({ mine }: { mine: Attendance['mine'] }) {
  const { c } = useTheme();
  const [label, fill, ink] = mine?.waitlisted
    ? ['In attesa', c.raised, c.text]
    : mine?.response === 'going'
      ? ['Ci sei', c.good, c.onGood]
      : mine?.response === 'maybe'
        ? ['Forse', c.raised, c.text]
        : mine?.response === 'out'
          ? ['Non ci sei', c.raised, c.dim]
          : ['Rispondi', c.accent, c.onAccent];
  return (
    <View style={{ backgroundColor: fill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text v="tiny" maxFontSizeMultiplier={1.3} style={{ color: ink }}>{label}</Text>
    </View>
  );
}
