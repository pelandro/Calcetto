import { View } from 'react-native';
import { useNow } from '@/lib/now';
import { Button, IconButton } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { Text } from '@/ui/Text';

const DAY = 86_400_000;
/** Gli stessi limiti del database. */
export const POLL = { min: 2, max: 4 };

/** Due proposte per cominciare: quella che si aveva in mente e il giorno dopo. */
export const firstOptions = (iso: string) => [iso, new Date(new Date(iso).getTime() + DAY).toISOString()];
/** Due volte la stessa data non e' una scelta. */
export const validOptions = (list: string[], now = Date.now()) =>
  list.length >= POLL.min && list.length <= POLL.max && new Set(list).size === list.length && list.every((d) => new Date(d).getTime() > now);

export function DateOptionsEditor({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const now = useNow();
  const set = (i: number, iso: string) => onChange(value.map((d, k) => (k === i ? iso : d)));
  return (
    <View style={{ gap: 10 }}>
      {value.map((d, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }}>
            <DateField value={new Date(d)} onChange={(v) => set(i, v.toISOString())} minimum={new Date(now)} maximum={new Date(now + 365 * DAY)} />
          </View>
          {value.length > POLL.min && <IconButton icon="close" label={`Togli la proposta ${i + 1}`} onPress={() => onChange(value.filter((_, k) => k !== i))} />}
        </View>
      ))}
      {value.length < POLL.max && (
        <Button small kind="plain" icon="plus" title="Aggiungi una data" testID="add-option" onPress={() => onChange([...value, new Date(new Date(value[value.length - 1]).getTime() + DAY).toISOString()])} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
      )}
      {!validOptions(value, now) && <Text v="small" tone="danger" accessibilityLiveRegion="polite">Servono date diverse fra loro e non ancora passate.</Text>}
    </View>
  );
}
