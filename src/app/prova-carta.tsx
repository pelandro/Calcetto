// TEMPORANEO: la carta che si inclina, dentro una pagina che scorre.
import { LiveCard } from '@/components/card/LiveCard';
import type { Stats } from '@/domain/types';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const EXAMPLE = { rated: 20, overall: 81, avg_rating: 8.1, goals: 52, assists: 37, played: 78, mvps: 14 } as Stats;

export default function ProvaCarta() {
  return (
    <Screen>
      <LiveCard width={300} card={{ kind: 'scacchi', reason: 'La tua carta' }} stats={EXAMPLE} player={{ name: 'Tu', role: 'CEN', tag: null, age: null, foot: null, avatarUrl: undefined, number: 10 }} />
      {Array.from({ length: 12 }, (_, i) => <Text key={i}>Sotto {i + 1}</Text>)}
      <Text v="strong">Fondo pagina</Text>
    </Screen>
  );
}
