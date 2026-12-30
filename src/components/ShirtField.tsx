import { shirtHolder, parseShirt } from '@/domain/person';
import { useLeagueData } from '@/state/league-data';
import { Field } from '@/ui/Field';

/** Il numero di maglia mentre lo si scrive: se in rosa ce l'ha gia' un altro, lo dice subito. */
export function useShirtHolder(value: string, member?: string) {
  const { active } = useLeagueData();
  return shirtHolder(active, parseShirt(value), member);
}

export function ShirtField({ value, onChange, holder }: { value: string; onChange: (v: string) => void; holder: { name: string } | undefined }) {
  return (
    <Field
      label="Numero di maglia"
      testID="shirt-number"
      value={value}
      onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 2))}
      keyboardType="number-pad"
      maxLength={2}
      placeholder="Facoltativo"
      error={holder ? `Il ${value} è già di ${holder.name}` : undefined}
    />
  );
}
